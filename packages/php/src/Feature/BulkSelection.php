<?php
declare(strict_types=1);
namespace Blade\Feature;

/** Short-lived, session-bound membership and form revisions for a complete filtered list. */
final class BulkSelection
{
    public const TTL = 600;
    public const CHUNK = 100;

    public function __construct(private Workspace $workspace, private string $runtime) {}

    public function handle(Context $ctx, string $resource, array $input): array
    {
        if ($ctx->channel !== 'ui' || $ctx->owner === '') throw new Failure('A tömeges művelet nem érhető el.', 403);
        if (!is_string($input['operation'] ?? null)) throw new Failure('Hibás tömeges művelet.');
        $action = $this->workspace->registry->get($resource, $input['operation']);
        if (!$action->bulk || !in_array('ui', $action->channels, true) || !$this->workspace->registry->tenantReady($ctx, $resource)) throw new Failure('A tömeges művelet nem érhető el.', 403);
        $dir = $this->runtime.'/bulk';
        try {
            if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) throw new \RuntimeException('Cannot create bulk selection storage.');
            $this->cleanup($dir);
            return match ($input['phase'] ?? null) {
                'prepare' => $this->prepare($ctx, $action, $input, $dir),
                'apply' => $this->apply($ctx, $action, $input, $dir),
                default => throw new Failure('Hibás tömeges művelet.'),
            };
        } catch (Failure $error) { throw $error; }
        catch (\Throwable $error) {
            error_log('61ade bulk selection: '.get_class($error));
            throw new Failure('A művelet nem hajtható végre.', 500);
        }
    }

    private function prepare(Context $ctx, Action $action, array $input, string $dir): array
    {
        $selection = $input['selection'] ?? null;
        if (array_diff(array_keys($input), ['operation', 'phase', 'selection']) || !is_array($selection) || array_diff(array_keys($selection), ['query', 'except'])
            || !is_array($selection['query'] ?? null) || array_diff(array_keys($selection['query']), ['filters', 'search', 'scope', 'sort'])
            || !is_array($selection['except'] ?? null) || !array_is_list($selection['except'])) throw new Failure('Hibás tömeges művelet.');
        $except = [];
        foreach ($selection['except'] as $id) {
            if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_.:-]{1,100}$/D', $id) || isset($except[$id])) throw new Failure('Hibás vagy ismétlődő jelölt sor.');
            $except[$id] = true;
        }
        $list = $this->workspace->registry->get($action->resource, 'list');
        if (!$list->listSource) throw new Failure('A tömeges művelet nem érhető el.', 403);
        $token = bin2hex(random_bytes(32));
        $base = $dir.'/'.hash('sha256', $ctx->owner).'-'.hash('sha256', $token);
        $members = $this->create($base.'.members');
        $rows = null;
        try {
            // Freeze membership before any describe/preview executor starts its own transaction.
            $ctx->db->beginTransaction();
            try {
                $this->workspace->executor->authorize($ctx, $list, null);
                $cursor = null; $seen = []; $count = 0;
                do {
                    $page = $list->listSource->read($ctx, [...$selection['query'], 'limit' => 200, 'numbered' => false, 'cursor' => $cursor]);
                    foreach ($page['items'] as $row) {
                        $id = $row['id'] ?? null;
                        if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_.:-]{1,100}$/D', $id) || isset($seen[$id])) throw new Failure('Az adat közben módosult. Nyisd meg újra.', 409);
                        $seen[$id] = true;
                        if (($row['_markable'] ?? true) === false || isset($except[$id])) continue;
                        $this->row($members, [$id, is_string($row['revision'] ?? null) ? $row['revision'] : '']); $count++;
                    }
                    $next = $page['next'];
                    if ($next !== null && ($next === $cursor || !$page['items'])) throw new Failure('Az adat közben módosult. Nyisd meg újra.', 409);
                    $cursor = $next;
                } while ($cursor !== null);
                $ctx->db->commit();
                $this->workspace->journal->record($ctx->actor->id, 'ui', $action->resource, 'list', '', 'success', tenant: $ctx->tenant);
                unset($seen);
            } catch (\Throwable $error) {
                if ($ctx->db->inTransaction()) $ctx->db->rollBack();
                throw $error;
            }
            rewind($members);
            $rows = $this->create($base.'.csv');
            $fields = null; $usages = []; $previewFailed = 0;
            $providers = $action->name === 'delete' ? $this->workspace->registry->usageProviders($action->resource) : [];
            $needsForm = (bool) ViewMetadata::formFields($action);
            while (($member = fgetcsv($members, escape: '')) !== false) {
                $id = $member[0];
                if ($needsForm) {
                    $form = $this->workspace->describe($ctx, $action, $id);
                    $this->workspace->journal->record($ctx->actor->id, 'ui', $action->resource, 'describe', $id, 'success', tenant: $ctx->tenant);
                } else {
                    $this->workspace->executor->authorize($ctx, $action, $id);
                    $form = ['fields' => [], 'values' => []];
                }
                $eligible = array_values(array_filter($form['fields'], static fn($f) => !($f['readOnly'] ?? false) && $f['name'] !== 'revision'
                    && !($action->name === 'delete' && $f['name'] === 'preview') && ($action->name !== 'update' || ($f['bulk'] ?? false))));
                if ($fields !== null && $fields != $eligible) throw new Failure('A sorok eltérő mezőjogosultságúak. Válassz azonos jogosultságú sorokat.', 403);
                if ($action->name === 'update' && !$eligible) throw new Failure('A tömeges művelet nem érhető el.', 403);
                $fields = $eligible;
                $revision = in_array('revision', array_column($form['fields'], 'name'), true) ? ($form['values']['revision'] ?? null) : '';
                if (!is_string($revision)) throw new Failure('Hibás tömeges művelet.');
                if ($list->listSource instanceof ListSource && in_array($action->name, ['update', 'delete'], true) && $member[1] !== '' && $revision !== '' && !hash_equals($member[1], $revision)) throw new Failure('Az adat közben módosult. Nyisd meg újra.', 409);
                $this->row($rows, [$id, $revision]);
                if ($providers) {
                    try {
                        // The same opted-in preview contract as the ordinary delete confirmation.
                        $values = ['preview' => '1', ...(in_array('revision', array_column($action->fields, 'name'), true) ? ['revision' => $revision] : [])];
                        $result = $this->workspace->executor->execute($ctx, $action->resource, $action->name, $id, $values, partial: true);
                        foreach ($result['usages'] ?? [] as $usage) $usages[$usage['label']] = ($usages[$usage['label']] ?? 0) + $usage['count'];
                    } catch (Failure) { $previewFailed++; }
                }
            }
            fclose($members); $members = null;
            unlink($base.'.members');
            fclose($rows); $rows = null;
            $state = ['owner' => $ctx->owner, 'actor' => $ctx->actor->id, 'tenant' => $ctx->tenant, 'resource' => $action->resource, 'action' => $action->name,
                'expires' => time() + self::TTL, 'count' => $count, 'next' => 0, 'position' => 0, 'fields' => array_column($fields ?? [], 'name'), 'values' => null];
            $manifest = $this->create($base.'.json');
            try { $this->write($manifest, $state); } finally { fclose($manifest); }
            return ['token' => $token, 'count' => $count, 'fields' => $fields ?? [], ...($providers ? ['usages' => array_map(static fn($label, $n) => ['label' => $label, 'count' => $n], array_keys($usages), $usages), 'previewFailed' => $previewFailed] : [])];
        } catch (\Throwable $error) {
            if (is_resource($members)) fclose($members);
            if (is_resource($rows)) fclose($rows);
            foreach (['.members', '.csv', '.json'] as $suffix) if (is_file($base.$suffix)) unlink($base.$suffix);
            throw $error;
        }
    }

    private function apply(Context $ctx, Action $action, array $input, string $dir): array
    {
        if (array_diff(array_keys($input), ['operation', 'phase', 'token', 'offset', 'values']) || !is_string($input['token'] ?? null)
            || !preg_match('/^[a-f0-9]{64}$/D', $input['token']) || !is_int($input['offset'] ?? null) || $input['offset'] < 0 || !is_array($input['values'] ?? null)) throw new Failure('Hibás tömeges művelet.');
        $base = $dir.'/'.hash('sha256', $ctx->owner).'-'.hash('sha256', $input['token']);
        $manifest = @fopen($base.'.json', 'r+');
        if ($manifest === false) throw new Failure('A tömeges kijelölés lejárt. Jelöld ki újra a sorokat.', 410);
        try {
            if (!flock($manifest, LOCK_EX | LOCK_NB)) throw new Failure('Az adat közben módosult. Nyisd meg újra.', 409);
            $state = json_decode(stream_get_contents($manifest), true, flags: JSON_THROW_ON_ERROR);
            if ($state['owner'] !== $ctx->owner || $state['actor'] !== $ctx->actor->id || $state['tenant'] !== $ctx->tenant || $state['resource'] !== $action->resource || $state['action'] !== $action->name) throw new Failure('Nincs hozzáférés.', 403);
            if ($state['expires'] < time()) throw new Failure('A tömeges kijelölés lejárt. Jelöld ki újra a sorokat.', 410);
            if ($input['offset'] !== $state['next'] || $state['next'] >= $state['count']) throw new Failure('Az adat közben módosult. Nyisd meg újra.', 409);
            if (array_diff(array_keys($input['values']), $state['fields'])) throw new Failure('Ismeretlen vagy nem írható mező.');
            $values = $input['values']; ksort($values);
            $hash = hash('sha256', json_encode($values, JSON_THROW_ON_ERROR));
            if ($state['values'] !== null && !hash_equals($state['values'], $hash)) throw new Failure('Hibás tömeges művelet.');
            $rows = @fopen($base.'.csv', 'r');
            if ($rows === false) throw new Failure('A tömeges kijelölés lejárt. Jelöld ki újra a sorokat.', 410);
            try {
                if (fseek($rows, $state['position']) !== 0) throw new \RuntimeException('Cannot read bulk selection.');
                $items = [];
                for ($i = 0; $i < min(self::CHUNK, $state['count'] - $state['next']); $i++) {
                    $row = fgetcsv($rows, escape: '');
                    if ($row === false || count($row) !== 2) throw new \RuntimeException('Incomplete bulk selection.');
                    $items[] = ['id' => $row[0], 'values' => [...$values, ...(in_array('revision', array_column($action->fields, 'name'), true) ? ['revision' => $row[1]] : [])]];
                }
                $state['position'] = ftell($rows);
            } finally { fclose($rows); }
            // Claim before executing: a lost response or interrupted request cannot replay a mutation.
            $state['next'] += count($items); $state['values'] = $hash; $state['expires'] = time() + self::TTL;
            $this->write($manifest, $state);
            $results = $this->workspace->executor->bulk($ctx, $action->resource, $action->name, $items);
            $success = 0; $errors = []; $cleared = [];
            foreach ($results as $result) {
                if (!$result['ok']) { $errors[] = ['id' => $result['id'], 'error' => $result['error']]; continue; }
                $success++;
                foreach ($result['data']['cleared'] ?? [] as $label => $n) $cleared[$label] = ($cleared[$label] ?? 0) + $n;
            }
            $next = $state['next'] < $state['count'] ? $state['next'] : null;
            if ($next === null) { unlink($base.'.csv'); unlink($base.'.json'); }
            return ['success' => $success, 'failed' => count($errors), 'errors' => $errors, ...($cleared ? ['cleared' => $cleared] : []), 'next' => $next];
        } finally { fclose($manifest); }
    }

    private function create(string $file): mixed
    {
        $handle = fopen($file, 'x+');
        if ($handle === false) throw new \RuntimeException('Cannot create bulk selection.');
        chmod($file, 0600);
        if (!flock($handle, LOCK_EX)) { fclose($handle); throw new \RuntimeException('Cannot lock bulk selection.'); }
        return $handle;
    }

    private function row(mixed $handle, array $values): void
    {
        if (fputcsv($handle, $values, escape: '') === false) throw new \RuntimeException('Cannot write bulk selection.');
    }

    private function write(mixed $handle, array $state): void
    {
        $json = json_encode($state, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT)."\n";
        rewind($handle);
        if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle) || !fsync($handle)) throw new \RuntimeException('Cannot save bulk selection.');
    }

    /** Bounded cleanup within this application's runtime, never removing a locked, active request. */
    private function cleanup(string $dir): void
    {
        $checked = 0;
        foreach (new \DirectoryIterator($dir) as $entry) {
            if (!$entry->isFile()) continue;
            if (++$checked > 100) break;
            $file = $entry->getPathname(); $handle = @fopen($file, 'r+');
            if ($handle === false) continue;
            try {
                if (!flock($handle, LOCK_EX | LOCK_NB)) continue;
                if (!str_ends_with($file, '.json')) {
                    // A process killed during prepare may leave a membership or row stream, without a manifest.
                    $base = preg_replace('/\.(csv|members)$/D', '', $file);
                    if ($base !== $file && !is_file($base.'.json') && $entry->getMTime() < time() - self::TTL) unlink($file);
                    continue;
                }
                $state = json_decode(stream_get_contents($handle), true);
                if (is_array($state) ? ($state['expires'] ?? 0) >= time() : $entry->getMTime() >= time() - self::TTL) continue;
                $base = substr($file, 0, -5);
                foreach (['.csv', '.members', '.json'] as $suffix) if (is_file($base.$suffix)) unlink($base.$suffix);
            } finally { fclose($handle); }
        }
    }
}
