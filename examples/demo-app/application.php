<?php
declare(strict_types=1);

/*
 * Feature demo (kitchen sink, R11): every demonstrable 61ade capability on synthetic data.
 * Extend it in the same batch whenever a new demonstrable capability lands in 61ade.
 * The base admin demo (/admin/) shows only what a new 61ade project starts with.
 */

use Blade\Admin\{Accounts, Administration};
use Blade\Authentication\{AuthHandlerLogin, LoginSecurity};
use Blade\Configuration\WorkspaceConfiguration;
use Blade\Feature\{Context, Failure, Field, SqlResource};
use Blade\Live\LiveConfig;
use Blade\Mail\{CommandDelivery, Delivery, Layout, LoginMessage};
use Blade\Navigation\{Menu, MenuCommand, MenuItem};
use Blade\Shell\{ApplicationDefinition, Identity, Logo, SignIn, SignInLink, Skin, SqlIdentityProvider};

require_once __DIR__.'/common.php';
$runtime = blade_demo_runtime('features');
if (!is_file(blade_demo_runtime().'/features.sqlite')) throw new RuntimeException('Run examples/demo-app/setup-workspace.php first.');
$db = blade_demo_db('features');
$languages = blade_demo_languages();

// Business modules: declarative JSON with explicitly registered handlers, plus one PHP-registered resource.
require_once __DIR__.'/signage.php';
$workspace = WorkspaceConfiguration::build($db, [__DIR__.'/modules/tasks.json', __DIR__.'/modules/readings.json', __DIR__.'/modules/signage.json', __DIR__.'/modules/catalog.json', __DIR__.'/modules/shelves.json', __DIR__.'/modules/registry.json', __DIR__.'/modules/approvals.json', __DIR__.'/modules/changes.json', __DIR__.'/modules/collections.json', __DIR__.'/modules/text-revisions.json', __DIR__.'/modules/media-sheets.json', __DIR__.'/modules/notifications.json'], static fn() => [
    ...blade_demo_signage_bindings(),
    'tasks.complete' => static function (Context $ctx, array $target): array {
        $ctx->db->prepare("UPDATE demo_tasks SET status = 'done' WHERE id = ?")->execute([$target['id']]);
        return [];
    },
    // Business rule across main and related storage: runs after the save, a field error rolls it back.
    'tasks.after_save' => static function (Context $ctx, string $id): array {
        $query = $ctx->db->prepare('SELECT t.status, COALESCE(s.notifications, 1) FROM demo_tasks t LEFT JOIN demo_task_settings s ON s.task_id = t.id WHERE t.id = ?');
        $query->execute([$id]);
        [$status, $notify] = $query->fetch(PDO::FETCH_NUM) ?: ['', 1];
        if ($status === 'progress' && !(int) $notify) throw new Failure('Javítsd a megjelölt mezőket.', 400, ['notify' => 'Folyamatban lévő feladatnál nem kapcsolható ki.']);
        return [];
    },
    // Declared activation (view.activate): double-click/Enter on a shelf item runs this record action.
    'shelves.stock' => static function (Context $ctx, array $target): array {
        $query = $ctx->db->prepare('SELECT title, quantity FROM demo_shelf_items WHERE id = ?');
        $query->execute([$target['id']]);
        [$title, $quantity] = $query->fetch(PDO::FETCH_NUM) ?: ['', 0];
        return ['reveal' => ['label' => 'Készlet', 'value' => $title.': '.(int) $quantity.' db', 'severity' => 'neutral']];
    },
    // Registry editor imitation: a key cannot move below itself; deleting a key removes its subtree and their values.
    'registry.key_guard' => static function (Context $ctx, ?array $target, array $values): void {
        if ($target === null) return;
        $query = $ctx->db->prepare('SELECT parent_id FROM demo_registry_keys WHERE id = ?');
        for ($parent = (string) ($values['parent_id'] ?? ''), $steps = 0; $parent !== '' && $steps < 64; $steps++) {
            if ($parent === (string) $target['id']) throw new Failure('Javítsd a megjelölt mezőket.', 400, ['parent_id' => 'A kulcs nem kerülhet saját maga alá.']);
            $query->execute([$parent]);
            $parent = (string) $query->fetchColumn();
        }
    },
    'registry.key_after_delete' => static function (Context $ctx, string $id): void {
        $subtree = 'WITH RECURSIVE subtree(id) AS (SELECT CAST(? AS TEXT) UNION SELECT CAST(k.id AS TEXT) FROM demo_registry_keys k JOIN subtree s ON k.parent_id = s.id)';
        $ctx->db->prepare("$subtree DELETE FROM demo_registry_values WHERE CAST(key_id AS TEXT) IN (SELECT id FROM subtree)")->execute([$id]);
        $ctx->db->prepare("$subtree DELETE FROM demo_registry_keys WHERE CAST(id AS TEXT) IN (SELECT id FROM subtree)")->execute([$id]);
    },
    // Text revisions (modules/text-revisions.json): which revision came before this one is the project's own rule (the
    // same document, the next lower id); the browser then reads both through `get`, under the ACL and field ACL.
    'text_revisions.previous' => static function (Context $ctx, array $target): array {
        $query = $ctx->db->prepare('SELECT p.id FROM demo_text_revisions t JOIN demo_text_revisions p ON p.document = t.document AND p.id < t.id WHERE t.id = ? ORDER BY p.id DESC LIMIT 1');
        $query->execute([$target['id']]);
        $previous = $query->fetchColumn();
        return ['previous' => $previous === false ? null : (string) $previous];
    },
    // Dialog showcase: each action asks for confirmation (Action `confirm`) and then acknowledges (`reveal` + severity).
    'tasks.dialog_neutral' => static fn(Context $ctx, array $target): array => ['reveal' => ['label' => 'Információ', 'value' => 'A művelet lefutott.', 'note' => 'Semleges nyugtázás: egyetlen Rendben gomb.', 'severity' => 'neutral']],
    'tasks.dialog_warning' => static fn(Context $ctx, array $target): array => ['reveal' => ['label' => 'Figyelmeztetés', 'value' => str_repeat('Hosszú figyelmeztető üzenet, amely természetesen tördelődik. ', 8), 'note' => 'Warning nyugtázás hosszú szöveggel.', 'severity' => 'warning']],
    'tasks.dialog_danger' => static fn(Context $ctx, array $target): array => ['reveal' => ['label' => 'Hiba', 'value' => 'A művelet sikertelen: '.str_repeat('részletes_hibaüzenet_törés_nélkül_', 6), 'note' => "Második sor.\nHarmadik sor.", 'severity' => 'danger']],
]);
require_once __DIR__.'/inbox.php';
blade_demo_inbox_register($workspace);
// Messages in folders (D14, FB-0296): a scoped list with the page's own filter dialog button and quick filters.
require_once __DIR__.'/messages.php';
blade_demo_messages_register($workspace);
// Key browser (registry.json `demo.registry-browser`): menu-less views for its public components. The keys as a Tree
// need an offered list view with a hierarchy on itself (the tree navigation's node view is embedded); the values list
// carries the toggle command `demo.subkey-values` and is read-only here (editing stays in the registry editor).
$workspace->registry->view('demo_registry_keys', 'Kulcsok', [['id' => 'kind', 'header' => 'Kulcstípus'], ['id' => 'name', 'header' => 'Kulcs neve'], ['id' => 'parent_id', 'header' => 'Szülőkulcs']], ['get'], id: 'demo_registry_nodes', menu: false);
$workspace->registry->subview('demo_registry_nodes', 'demo_registry_nodes', 'parent_id');
$workspace->registry->view('demo_registry_values', 'Értékek', [['id' => 'name', 'header' => 'Név'], ['id' => 'type', 'header' => 'Típus', 'width' => 240], ['id' => 'data', 'header' => 'Adat']], ['get', 'create'], id: 'demo_registry_browser_values', menu: false, commands: ['demo.subkey-values']);
$notes = new SqlResource('notes', 'notes', 'id', [new Field('title', 'Cím', required: true)], 'owner_id', ['owner_id' => '1']);
$notes->register($workspace->registry, 'Jegyzetek', rowSelection: true, icon: 'bi bi-sticky', guide: 'A legegyszerűbb PHP-ban regisztrált erőforrás (SqlResource): egy kötelező mező, létrehozás, szerkesztés és sorjelöléssel tömeges törlés. A lista élő adat: ha a jegyzet máshol módosul, a lista magától frissül.'."\n\n".'Nyisd meg a nézetet két böngészőlapon, vegyél fel az egyiken egy jegyzetet, és figyeld a másikat.');
$notes->registerDelete($workspace->registry);
// A record with a file in the project's own storage (FB-0167): upload and GET actions of the project, one save.
require_once __DIR__.'/attachments.php';
blade_demo_attachments_register($workspace);
require_once __DIR__.'/contacts.php';
blade_demo_contacts_register($workspace);
// A list over rows computed in PHP instead of an SQL table (ProviderResource, docs/workspaces.md#provider-lists).
require_once __DIR__.'/service-report.php';
blade_demo_service_report_register($workspace);
// Two-panel virtual file manager (framework capability); mounts and upload limits are demo configuration.
$files = blade_demo_files();
$files->register($workspace);
// Visual diagram editor (framework capability) as a network topology builder; palette and link types are demo configuration.
blade_demo_topology()->register($workspace);
// Digital signage scheduler: framework event calendar over the media assets, plus the per-day playlist API.
blade_demo_signage_register($workspace, $files);

// Synthetic nested menu: standard read-only views over the existing campaign sheets and text revisions.
$workspace->registry->view('demo_media_sheets', 'Lapnéző', [
    ['id' => 'file_id', 'header' => 'Kép'], ['id' => 'title', 'header' => 'Megnevezés'],
    ['id' => 'client', 'header' => 'Megrendelő'], ['id' => 'channel', 'header' => 'Csatorna'], ['id' => 'year', 'header' => 'Év'],
], ['get'], group: 'Skinek', icon: 'bi bi-images', rowHeight: 56, id: 'demo.fantasy-sheets');
$workspace->registry->view('demo_text_revisions', 'Szövegek', [
    ['id' => 'document', 'header' => 'Dokumentum'], ['id' => 'sequence', 'header' => 'Változat'],
    ['id' => 'note', 'header' => 'Változás leírása'], ['id' => 'characters', 'header' => 'Karakter'],
], ['get'], group: 'Skinek', icon: 'bi bi-journal-text', id: 'demo.fantasy-texts');

// Mandatory administration with every sign-in switch: OAuth permission, e-mail confirmation, default language.
$accounts = new Accounts($workspace, 'accounts', 'id', 'email', 'display_name', 'password_hash',
    createDefaults: ['active' => 1, 'can_manage' => 0], languages: $languages, oauth: true, emailConfirmation: false);
$identities = Administration::register($workspace, $accounts, new SqlIdentityProvider(
    $workspace->db, 'accounts', 'id', 'email', 'password_hash', 'display_name', ['active', 'can_manage'],
    allowed: static fn(array $row) => (bool) $row['active'],
));

// Second factor by e-mail. @example.test mail always goes to a local writer read in the synthetic
// mailbox (/mailbox/); it takes the arguments of the host mail helper. Only when the Git-ignored
// .env names the helper and an allowed sender does mail to real addresses go out through it.
$arguments = ['--from={from_address}', '--from-name={from_name}', '--to={recipient}', '--subject={subject}', '--html', '--body-file={body_file}'];
$outbox = new CommandDelivery([blade_demo_php(), __DIR__.'/bin/outbox.php', blade_demo_runtime('outbox'), ...$arguments], 'noreply@example.test', '61ade feature demó', $runtime);
$helper = blade_demo_setting('BLADE_DEMO_MAIL_HELPER');
$sender = blade_demo_setting('BLADE_DEMO_MAIL_FROM');
$delivery = $helper && $sender ? new class($outbox, new CommandDelivery([blade_demo_php(), $helper, ...$arguments, '--transport=auto'], $sender, '61ade feature demó', $runtime)) implements Delivery {
    public function __construct(private Delivery $outbox, private Delivery $helper) {}
    public function send(string $recipient, string $subject, string $html, string $text): void
    {
        (str_ends_with(strtolower($recipient), '@example.test') ? $this->outbox : $this->helper)->send($recipient, $subject, $html, $text);
    }
} : $outbox;
$authentication = new LoginSecurity(
    workspace: $workspace,
    identities: $identities,
    delivery: $delivery,
    // Project-level overrides of the framework mail: texts and accent colour, never the markup.
    message: new LoginMessage('61ade feature demó', [
        'subject' => '{application} – belépési kód',
        'footer' => 'A 61ade feature demó automatikus levele.',
    ], layout: new Layout('#0f7b6c')),
    runtime: $runtime,
    emailAttribute: 'email',
    defaultEmailConfirmation: false,
);

// External sign-in through the standalone _AuthHandler library (symlinked as lib/_AuthHandler,
// assets under public/lib/_AuthHandler). The Google and Facebook buttons always show in its
// overlay; the client keys go into the Git-ignored examples/demo-app/.env (see docs/authentication.md).
$site = blade_demo_setting('BLADE_DEMO_URL');
$oauth = new AuthHandlerLogin(
    dirname(__DIR__, 2).'/lib/_AuthHandler', 'lib/_AuthHandler',
    [
        'Google' => ['keys' => ['id' => (string) blade_demo_setting('BLADE_DEMO_GOOGLE_CLIENT_ID'), 'secret' => (string) blade_demo_setting('BLADE_DEMO_GOOGLE_CLIENT_SECRET')], 'scope' => 'openid email profile'],
        'Facebook' => ['keys' => ['id' => (string) blade_demo_setting('BLADE_DEMO_FACEBOOK_CLIENT_ID'), 'secret' => (string) blade_demo_setting('BLADE_DEMO_FACEBOOK_CLIENT_SECRET')], 'scope' => 'email'],
    ],
    $accounts, $identities, $workspace, $runtime.'/oauth-identities.sqlite', $site,
);

// Application skins (synthetic, neutral palettes over a light and a dark base, and a Blade Night child with the public
// Blade palette): granted per account, everyone else keeps the factory themes.
$slate = new Skin('demo-slate', 'Pala', 'skins/demo-slate.css');
$ink = new Skin('demo-ink', 'Tinta', 'skins/demo-ink.css', base: 'dark');
$ember = new Skin('demo-ember', 'Parázs', 'skins/demo-ember.css', base: 'blade-night');
$skins = static function (Identity $actor) use ($db, $slate, $ink, $ember): array {
    $email = $db->prepare('SELECT email FROM accounts WHERE id = ?');
    $email->execute([$actor->id]);
    return match ($email->fetchColumn()) {
        'skin@example.test' => [$slate],
        'skins@example.test' => [$slate, $ink],
        'bladeskin@example.test' => [$ember],
        default => [],
    };
};

// Live data: polling unless the Git-ignored .env names the WebSocket endpoint served by the Infra unit (docs/demos.md).
// The same unit serves the starter admin and the tenant demo at <endpoint>/admin and <endpoint>/tenants.
$liveEndpoint = blade_demo_setting('BLADE_DEMO_LIVE_ENDPOINT');
// Opt in to the synthetic map origins for a routed browser demo. No external service is contacted on startup.
$mapSources = blade_demo_setting('BLADE_DEMO_MAP_SOURCES') === '1';

return new ApplicationDefinition(
    title: '61ade feature demó', version: '0.2.0', identities: $identities,
    // Static menu: a not yet implemented module and a policy-filtered item (consumer flag can_manage).
    menu: new Menu([
        new MenuItem('library', 'Nyilvántartás', [
            new MenuItem('documents', 'Dokumentumok', icon: 'bi bi-file-earmark-text'),
            new MenuItem('members', 'Tagok', visible: static fn(Identity $actor) => (bool) $actor->attributes['can_manage'], icon: 'bi bi-person-vcard'),
        ], icon: 'bi bi-archive'),
    ]),
    runtime: $runtime,
    sessionName: 'blade_demo',
    workspace: $workspace,
    authentication: $authentication,
    languages: $languages,
    accounts: $accounts,
    oauth: $oauth,
    skins: $skins,
    // Toolkit consumer (docs/demos.md#toolkit-consumer): the project module built from frontend/src by tools/build.mjs.
    modules: ['app/demo.js'],
    imageSources: $mapSources ? ['https://tiles.example.org'] : [],
    connectSources: $mapSources ? ['https://geocode.example.org'] : [],
    // Its stylesheet, built from the CSS the module's sources import; linked on signed-in pages after admin.css and skins.
    stylesheets: ['app/demo.css'],
    // Sign-in customization (docs/shell.md#sign-in-branding): the framework's product logo (docs/brand.md) in the window
    // and the top row (the window's copy is the named one), a sign-in stylesheet on the supported hooks, a notice and
    // a sign-in module filling the window's footer slot.
    logo: new Logo(placement: 'both'),
    signInStylesheets: ['branding/sign-in.css'],
    signIn: new SignIn('Szintetikus demó: a fiókok és az adatok kitaláltak.', [new SignInLink('Nyilvános demó', '/public/')], closeHref: '/public/'),
    signInModules: ['branding/sign-in.js'],
    // Menu-row command (docs/shell.md#menu-commands): the module's `demo.workbench` opens a long-lived work window; the
    // entry also shows the pending approvals' live count.
    menuCommands: [new MenuCommand('demo.workbench', 'Munkaasztal', icon: 'bi bi-pencil', tooltip: 'Munkaablak: nézetváltáskor is nyitva marad', attention: 'demo_approvals')],
    // Menu icons of the view groups (docs/shell.md#menu-group-icons); the framework's Adminisztráció keeps its own.
    menuGroupIcons: ['Feature demó' => 'bi bi-stars', 'Digitális kijelző' => 'bi bi-tv', 'Skinek' => 'bi bi-palette'],
    menuSubgroups: ['demo.fantasy-sheets' => 'Classic fantasy', 'demo.fantasy-texts' => 'Classic fantasy'],
    // View guides of the framework's own views (docs/workspaces.md#view-guide); the demo's views declare their own.
    guides: blade_demo_admin_guides(),
    // The location bar's history Back button on every page (docs/shell.md#location-bar-back); Mérések leaves it out.
    locationBack: true,
    live: $liveEndpoint ? new LiveConfig('websocket', $liveEndpoint, applications: [
        'admin' => __DIR__.'/admin-application.php',
        'tenants' => __DIR__.'/tenant-application.php',
        'public' => __DIR__.'/public-application.php',
    ]) : new LiveConfig(),
);
