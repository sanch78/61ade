<?php
declare(strict_types=1);
namespace Blade\Feature;
final readonly class Action
{
    /** The presentations of a form's field sections (`formSections`). */
    public const FORM_SECTIONS = ['panels', 'accordion', 'accordion-multiple'];
    /**
     * Resolver returns backend target ['id','owner',...] before permission evaluation; an optional
     * 'acl_id' separates the ACL object from the audited object, 'audit' adds non-sensitive IDs.
     * $upload: multipart transport limit in bytes, or an UploadPolicy (direct multipart up to maxSizeBytes × maxFiles
     * plus the chunked transfer protocol `__upload`); null keeps the action JSON-only.
     * $get: field-free read that is also served over GET/HEAD (e.g. an <img> or <video> source).
     * $display: fields its form shows read-only before its input fields (FB-0171), with their values from $formValues
     * or the record's `get`; never input: a request that sends one is refused like any unknown field.
     * $formSections: how its form shows the fields' sections (docs/workspaces.md#form-sections): 'panels' (framed
     * panels that size the form to its content), 'accordion' (one section open at a time, sharing a fixed height, like
     * the Accordion component) or 'accordion-multiple' (several open sections share it).
     * $flushSections: accordion sections run edge to edge of the form, without the frame and the form's margin, as an
     * Accordion fills its region (needs an accordion $formSections).
     * $commandLabel: optional list command caption (also its form window title), translated like $label. Null keeps
     * the built-in create/update captions and otherwise $label; the submit label and execution are unchanged.
     * $enabledWhen: 'attention' enables a collection command only while its list view's live attention count is
     * positive. Presentation only: the handler and executor still enforce authorization and business rules.
     * $job (docs/workspaces.md#jobs): the action starts a long-running job and answers `{job: {id, resource, action}}`.
     * `true` runs the handler `fn(Context, array $target, array $values, Job $job)` on 61ade's JobQueue (its inputs are
     * stored, so no secret or password field); a JobSource is the consumer's own engine, whose start() the executor
     * calls instead of the handler. $heartbeat: seconds without a report after which the job window warns (5–3600).
     */
    public function __construct(public string $resource, public string $name, public string $label, public array $fields, public \Closure $handler, public ?\Closure $resolve = null, public bool $write = false, public bool $collection = false, public array $channels = ['ui','api'], public ?ListReader $listSource = null, public ?\Closure $formValues = null, public ?\Closure $editHandler = null, public ?string $icon = null, public bool $bulk = false, public ?array $confirm = null, public int|UploadPolicy|null $upload = null, public bool $get = false, public array $display = [], public string $formSections = 'panels', public bool $flushSections = false, public ?string $commandLabel = null, public bool|\Blade\Jobs\JobSource $job = false, public int $heartbeat = 30, public ?string $enabledWhen = null)
    {
        if ($job !== false && ($get || $upload !== null || $bulk || $collection || $editHandler !== null || ($job === true && array_filter($fields, static fn($field) => $field->secret || $field->type === 'password')))) throw new \InvalidArgumentException('A job action is a single, JSON action without secret inputs: '.$resource.'.'.$name);
        if ($enabledWhen !== null && ($enabledWhen !== 'attention' || !$collection || $name === 'list')) throw new \InvalidArgumentException('Attention enabling requires a collection command.');
        if ($heartbeat < 5 || $heartbeat > 3600) throw new \InvalidArgumentException('A job heartbeat is 5 to 3600 seconds.');
        if ($commandLabel !== null && trim($commandLabel) === '') throw new \InvalidArgumentException('A command label must not be empty.');
        if ($flushSections && $formSections === 'panels') throw new \InvalidArgumentException('Flush sections need accordion form sections.');
        if (!in_array($formSections, self::FORM_SECTIONS, true)) throw new \InvalidArgumentException('Invalid form sections: '.$formSections);
        if ($confirm !== null) self::checkConfirm($confirm);
        if ($upload !== null && ((is_int($upload) && $upload < 1) || $bulk || $collection)) throw new \InvalidArgumentException('Invalid upload action.');
        if ($get && ($write || $upload !== null || $bulk || $collection || $fields)) throw new \InvalidArgumentException('GET actions must be field-free reads.');
        if ($icon !== null && !preg_match('/^[a-zA-Z0-9_ -]{1,150}$/D', $icon)) throw new \InvalidArgumentException('Invalid action icon classes.');
        if ($bulk && ($name === 'create' || !$resolve || $collection || array_filter($fields, static fn($field) => $field->secret || $field->type === 'password'))) throw new \InvalidArgumentException('Bulk actions must target individual objects without secret inputs.');
        foreach ([$resource,$name] as $id) if (!preg_match('/^[a-z][a-z0-9_.-]*$/D',$id)) throw new \InvalidArgumentException('Invalid action');
        foreach ($fields as $field) if (!$field instanceof Field) throw new \InvalidArgumentException('Invalid field');
        // A displayed value is readable: never a secret, a password or one of the inputs; names are unique.
        $shown = [];
        foreach ($display as $field) {
            if (!$field instanceof Field || $field->secret || $field->type === 'password' || isset($shown[$field->name]) || in_array($field->name, array_map(static fn($f) => $f->name, $fields), true)) throw new \InvalidArgumentException('Invalid display field');
            $shown[$field->name] = true;
        }
        // A condition names another field of the record; one the action carries must not be conditional itself (nor in a
        // conditional section, FB-0240).
        $known = array_column($fields, null, 'name');
        foreach ($fields as $field) if ($field->visibleWhen !== null && (($controller = $known[$field->visibleWhen['field']] ?? null)?->visibleWhen !== null || $controller?->sectionVisibleWhen !== null)) throw new \InvalidArgumentException('A field condition cannot depend on a conditional field.');
        // An exclusive choice empties optional fields of the same action, never a secret one.
        foreach ($fields as $field) foreach ($field->clears as $other) if (!isset($known[$other]) || $known[$other]->secret || $known[$other]->required) throw new \InvalidArgumentException('An exclusive field clears an unknown field: '.$field->name);
    }

    /** Resolve the handler's context. Collection commands have no caller-supplied record. */
    public function target(Context $ctx, ?string $id): array
    {
        if ($this->collection && !$this->listSource && $id !== null) throw new Failure('A gyűjteményművelet nem fogad rekordazonosítót.');
        return $this->resolve ? ($this->resolve)($ctx, $id) : ['id' => $id, 'owner' => null];
    }

    /** [object, ACL object, owner] for both the action and its fields. A collection grant is checked without a row. */
    public function aclTarget(array $target): array
    {
        if ($this->collection) return [null, null, null];
        $id = isset($target['id']) ? (string) $target['id'] : null;
        return [$id, isset($target['acl_id']) ? (string) $target['acl_id'] : $id, isset($target['owner']) ? (string) $target['owner'] : null];
    }

    /** Browser-visible confirmation prompt shown before the action runs. Plain text only. */
    private static function checkConfirm(array $confirm): array
    {
        $allowed = ['message' => 1, 'title' => 1, 'severity' => 1, 'confirm_label' => 1, 'cancel_label' => 1];
        if (array_diff_key($confirm, $allowed) || !isset($confirm['message']) || !is_string($confirm['message']) || $confirm['message'] === '') throw new \InvalidArgumentException('Invalid action confirmation.');
        foreach (['title', 'confirm_label', 'cancel_label'] as $key) if (isset($confirm[$key]) && !is_string($confirm[$key])) throw new \InvalidArgumentException('Invalid action confirmation.');
        if (isset($confirm['severity']) && !in_array($confirm['severity'], ['neutral', 'warning', 'danger'], true)) throw new \InvalidArgumentException('Invalid action confirmation severity.');
        return $confirm;
    }
}
