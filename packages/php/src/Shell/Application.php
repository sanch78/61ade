<?php

declare(strict_types=1);

namespace Blade\Shell;

use Blade\Authentication\PasswordAttempts;
use Blade\Feature\Failure;
use Blade\Feature\Workspace;
use Blade\I18n\Translator;

/** Framework-owned session, password, email confirmation and remembered-device flow. */
final class Application
{
    public function __construct(private ApplicationDefinition $definition)
    {
    }

    public function run(): void
    {
        // A browser drops a `__Host-` cookie that is not Secure or names a Domain, so such a request is refused, not half signed in.
        if ($this->definition->hostCookie()) {
            if (!$this->secure()) throw new \RuntimeException('A __Host- session cookie needs HTTPS.');
            if (session_status() !== PHP_SESSION_ACTIVE) ini_set('session.cookie_domain', '');
        }
        $this->headers();
        $settings = $this->definition->languages;
        $requested = $_COOKIE[$this->definition->sessionName.'_language'] ?? null;
        if (isset($_SERVER['HTTP_AUTHORIZATION'])) $requested = $_SERVER['HTTP_X_BLADE_LOCALE'] ?? $requested;
        Translator::configure($settings, is_string($requested) ? $requested : null);
        header('Content-Language: '.Translator::locale());
        // External sign-in (AuthHandler) uses its own short session, before the 61ade session.
        $external = $this->definition->oauth?->intercept($this->definition->sessionName, $this->definition->cookiePath, $this->definition->title);
        $this->startSession();
        $workspace = $this->definition->workspace;
        $identity = $this->currentIdentity();
        $guest = $identity ? null : $this->definition->publicActor();
        if ($guest) {
            // A public visitor has a session for CSRF/live state, never an authenticated identity.
            $_SESSION['publicIdentity'] = $guest->id;
            $_SESSION['publicCredentialVersion'] = $workspace?->version($guest->id) ?? 0;
            unset($_SESSION['tenant']);
        } else {
            unset($_SESSION['publicIdentity'], $_SESSION['publicCredentialVersion']);
        }
        $signInRequested = ($_GET['signin'] ?? null) === '1' || isset($_SESSION['loginNotice']);
        $error = '';
        $username = '';
        if (!$identity && isset($_SESSION['loginNotice'])) {
            $error = (string) $_SESSION['loginNotice'];
            unset($_SESSION['loginNotice']);
        }
        if (!$identity && $external !== null) {
            $this->externalLogin($external);
        }

        if (isset($_GET['blade'])) {
            if (!$workspace) {
                http_response_code(404);
                return;
            }
            $workspace->http($identity ?? $guest, $this->definition->identities, $_SESSION['csrf'], $this->definition->runtime, $identity ? ($_SESSION['tenant'] ?? null) : null);
        }
        // Active tenant of the shell: the session's choice while it is a membership, else the first one (none: null).
        $tenancy = $identity ? $workspace?->tenancy : null;
        $tenant = $tenancy?->select($identity->id, $_SESSION['tenant'] ?? null);
        if ($tenancy && ($_SESSION['tenant'] ?? null) !== $tenant) $_SESSION['tenant'] = $tenant;
        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            try {
                $token = $_POST['csrf'] ?? null;
                if (!is_string($token) || !hash_equals($_SESSION['csrf'], $token)) {
                    $workspace?->journal->record($identity?->id ?? '', 'ui', 'session', 'csrf', '', 'rejected');
                    throw new Failure('A munkamenet lejárt. Kérjük, próbáld újra.', 403);
                }
                $action = $_POST['action'] ?? '';
                if ($action === 'language') {
                    $locale = $_POST['locale'] ?? null;
                    if (!$settings->selector || !is_string($locale) || !isset($settings->languages[$locale])) throw new Failure('Ismeretlen nyelv.');
                    $this->languageCookie($locale);
                    $this->redirect($signInRequested && !$identity);
                } elseif ($action === 'tenant' && $tenancy) {
                    $this->switchTenant($identity, $tenancy, $_POST['tenant'] ?? null);
                } elseif ($action === 'logout') {
                    $this->logout($identity);
                } elseif (!$identity && $this->definition->oauth?->exclusive && in_array($action, ['login', 'confirm_login', 'resend_login', 'cancel_login', 'change_password', 'cancel_password_change'], true)) {
                    // OAuth-only sign-in: none of the 61ade password, code or password-change flows.
                    $workspace?->journal->record('', 'ui', 'session', 'login', '', 'rejected');
                    throw new Failure('A jelszavas belépés ki van kapcsolva; lépj be külső fiókkal.', 403);
                } elseif ($action === 'login' && !$identity) {
                    $username = is_string($_POST['username'] ?? null) ? trim($_POST['username']) : '';
                    $this->login($username);
                } elseif (!$identity && in_array($action, ['confirm_login', 'resend_login', 'cancel_login'], true)) {
                    $this->confirmation($action);
                } elseif (!$identity && in_array($action, ['change_password', 'cancel_password_change'], true)) {
                    $this->passwordChange($action);
                } else {
                    throw new Failure('Ismeretlen művelet.');
                }
            } catch (Failure $failure) {
                http_response_code($failure->status);
                if ($failure->status === 429) header('Retry-After: 60');
                $error = $failure->getMessage();
            }
        }

        $definition = $this->definition;
        $authPost = $_SERVER['REQUEST_METHOD'] === 'POST' && in_array($_POST['action'] ?? null, ['login', 'confirm_login', 'resend_login', 'change_password'], true);
        $signingIn = !$identity && (!$guest || $signInRequested || $authPost || isset($_SESSION['pendingLogin']) || isset($_SESSION['pendingPasswordChange']));
        // The public actor remains the background of every sign-in step; member rights arrive only after sign-in.
        $actor = $identity ?? $guest;
        $csrf = $_SESSION['csrf'];
        $escape = static fn(string $text): string => htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        // Cache keys of every shell asset from its file (docs/toolkit.md#cache-keys); one stat per asset and page.
        $keys = new AssetKeys($definition, $_SERVER);
        $bootstrap = [
            'protocol' => 1,
            'i18n' => ['locale'=>Translator::locale(),'languages'=>$settings->languages,'flags'=>$settings->flags,'selector'=>$settings->selector && count($settings->languages)>1,'messages'=>Translator::messages()],
            'title' => Translator::text($definition->title),
            'version' => $definition->version,
            'authenticated' => $identity !== null,
            ...($guest ? ['publicAccess' => true, 'guest' => true, 'signingIn' => $signingIn] : []),
            'username' => $username,
            'error' => $error,
            'rememberAvailable' => $definition->authentication !== null,
            'rememberDays' => $definition->authentication?->rememberDays,
            'loginIdentifier' => $definition->accounts ? 'email' : 'username',
            'oauth' => $signingIn && $definition->oauth?->enabled(),
        ];
        if ($signingIn && $definition->oauth?->exclusive) $bootstrap['oauthOnly'] = true;
        if (!$identity && !$definition->oauth?->exclusive && isset($_SESSION['pendingPasswordChange'])) {
            $bootstrap['passwordChange'] = ['expires' => $_SESSION['pendingPasswordChange']['expires']];
        }
        if (!$identity && !$definition->oauth?->exclusive && isset($_SESSION['pendingLogin'])) {
            $pending = $_SESSION['pendingLogin'];
            $bootstrap['confirmation'] = ['email' => $pending['email'], 'expires' => $pending['expires']];
        }
        // Page kind for project CSS (`data-blade-page` on <html>), in the order the shell picks its window.
        $page = !$signingIn ? 'shell' : (isset($bootstrap['passwordChange']) ? 'password-change' : (isset($bootstrap['confirmation']) ? 'confirmation' : 'sign-in'));
        // The logo (top menu row, sign-in windows): without a declaration the product logo (no image: the shell inlines
        // it); declared images as keyed URLs; `Logo::none()` none.
        $logo = $definition->logo ?? new Logo();
        if ($logo->shown) {
            $bootstrap['logo'] = $logo->image === null
                ? ['label' => $logo->label === null ? Logo::PRODUCT_LABEL : Translator::text($logo->label), 'placement' => $logo->placement]
                : ['image' => $keys->url($logo->image), 'label' => Translator::text($logo->label ?? $definition->title), 'placement' => $logo->placement];
            if ($logo->darkImage !== null) $bootstrap['logo']['dark'] = $keys->url($logo->darkImage);
        }
        // Signed-out pages only: the windows' notice and links (translated here, plain text) and the sign-in modules.
        if ($signingIn && ($signIn = $definition->signIn) && ($signIn->notice !== null || $signIn->links || $signIn->closeHref !== null)) {
            $bootstrap['signIn'] = array_filter([
                'closeHref' => $signIn->closeHref,
                'notice' => $signIn->notice === null ? null : Translator::text($signIn->notice),
                'links' => array_map(static fn(SignInLink $link) => ['label' => Translator::text($link->label), 'href' => $link->href], $signIn->links),
            ], static fn($value) => $value !== null && $value !== []);
        }
        if ($signingIn && $definition->signInModules) $bootstrap['signInModules'] = array_map(static fn(string $module): string => $keys->url($module), $definition->signInModules);
        $skins = $actor ? $this->skins($actor) : [];
        if ($actor) {
            if ($skins) $bootstrap['skins'] = array_map(static fn(Skin $skin) => ['id' => $skin->id, 'label' => Translator::text($skin->label), 'base' => $skin->base], $skins);
            $bootstrap['userId'] = $actor->id;
            $bootstrap['displayName'] = $actor->displayName;
            $bootstrap['menu'] = $definition->menu->project($actor);
            // Project ES modules (page-relative, with their cache keys) the shell imports before the first route.
            if ($definition->modules) $bootstrap['modules'] = array_map(static fn(string $module): string => $keys->url($module), $definition->modules);
            // The application's default largest height of fitted windows, only when declared (the browser falls back to 800).
            if ($definition->windowMaxHeight !== null) $bootstrap['windowMaxHeight'] = $definition->windowMaxHeight;
            // The location bar's Back button by default (docs/shell.md#location-bar-back), only when switched on.
            if ($definition->locationBack) $bootstrap['locationBack'] = true;
            // The location bar's level icons by default (docs/shell.md#location-bar-icons), only when switched on.
            if ($definition->locationIcons) $bootstrap['locationIcons'] = true;
            if ($tenancy) $bootstrap['tenant'] = ['current' => $tenant, 'choices' => array_map(static fn($id, $name) => ['id' => (string) $id, 'name' => $name], array_keys($memberships = $tenancy->memberships($identity->id)), $memberships)];
            if ($workspace) {
                $bootstrap['views'] = $workspace->views($actor, $tenant);
                foreach ($bootstrap['views'] as $index => $view) {
                    $subgroup = $definition->menuSubgroups[$view['id']] ?? null;
                    if ($subgroup !== null) $bootstrap['views'][$index]['subgroup'] = Translator::text($subgroup);
                }
                $separators = array_values(array_intersect(array_map(Translator::text(...), $definition->menuSeparators), array_column($bootstrap['views'], 'group')));
                if ($separators) $bootstrap['menuSeparators'] = $separators;
                // Icons of the offered groups, by translated label like the views' `group` (docs/shell.md#menu-group-icons).
                $groupIcons = [];
                foreach ($workspace->registry->groupIcons() as $group => $icon) {
                    if (in_array($label = Translator::text((string) $group), array_column($bootstrap['views'], 'group'), true)) $groupIcons[$label] = $icon;
                }
                if ($groupIcons) $bootstrap['menuGroupIcons'] = $groupIcons;
                $bootstrap['csrf'] = $csrf;
                // A signed-in user's settings of this application path; without the table the page stays browser-local.
                if ($identity && ($path = \Blade\Preferences\UserPreferences::path((string) ($_SERVER['REQUEST_URI'] ?? ''))) !== null
                    && ($preferences = $workspace->preferences->bootstrap($identity->id, $path, $tenant)) !== null) $bootstrap['preferences'] = $preferences;
                if ($identity && ($context = $this->treeSnapshotContext($workspace, $bootstrap['views'], $identity, $tenant, $csrf)) !== null) {
                    $bootstrap['treeSnapshotContext'] = $context;
                }
                $bootstrap['live'] = $definition->live->metadata();
            }
            $selects = array_values(array_filter(array_map(static fn($select) => $select->project($actor), $definition->menuSelects)));
            if ($selects) $bootstrap['menuSelects'] = $selects;
            if ($definition->menuTrailing) {
                // Match offered entries to original declarations before translating group IDs.
                $menuTargets = [];
                foreach ($selects as $select) $menuTargets['select:'.$select['id']] = true;
                foreach ($bootstrap['views'] ?? [] as $view) {
                    if (($view['menu'] ?? true) === false || isset($view['record'])) continue;
                    $group = $workspace->registry->viewById($view['id'])->group;
                    $menuTargets[$group === null ? 'view:'.$view['id'] : 'group:'.$group] = true;
                }
                $trailing = [];
                foreach ($definition->menuTrailing as $target) {
                    if (!isset($menuTargets[$target])) continue;
                    $id = str_starts_with($target, 'group:') ? 'group:'.Translator::text(substr($target, 6)) : $target;
                    $trailing[$id] = true;
                }
                if ($trailing) $bootstrap['menuTrailing'] = array_keys($trailing);
            }
            // Menu-row commands offered to the actor; `attention` only names a view the actor is offered.
            $views = array_column($bootstrap['views'] ?? [], 'id');
            $commands = array_values(array_filter(array_map(static fn($command) => $command->project($actor, $views), $definition->menuCommands)));
            if ($commands) $bootstrap['menuCommands'] = $commands;
        }
        session_write_close();
        // Only a signed-in document may widen the policy sent before authentication.
        if ($identity && ($definition->imageSources || $definition->connectSources)) {
            $this->contentSecurityPolicy($definition->imageSources, $definition->connectSources);
        }
        require dirname(__DIR__, 2).'/templates/shell.php';
    }

    /** A reload may reuse Tree rows only in the same signed-in session and list policy. */
    private function treeSnapshotContext(Workspace $workspace, array $views, Identity $actor, ?string $tenant, string $csrf): ?string
    {
        $resources = [];
        foreach ($views as $view) {
            if ($view['kind'] !== 'list' || !($view['options']['subview']['shared'] ?? false)) continue;
            $resource = $view['resource'];
            $resources[] = $resource;
            array_push($resources, ...array_column($workspace->registry->countFields($resource), 'resource'));
        }
        if (!$resources) return null;
        $ctx = $workspace->context($actor, tenant: $tenant);
        $sources = [];
        foreach (array_unique($resources) as $resource) {
            $rules = $workspace->acl->rules($actor->id, $resource, 'list', 'ui');
            usort($rules, static fn(array $left, array $right): int => $left['id'] <=> $right['id']);
            try {
                $realm = $workspace->registry->realm($ctx, $resource);
            } catch (Failure) {
                $realm = false;
            }
            $sources[$resource] = [$realm, $rules];
        }
        ksort($sources);
        return hash_hmac('sha256', json_encode(['tree-snapshot-v1', $actor->id, $tenant, Translator::locale(), $sources], JSON_THROW_ON_ERROR), $csrf);
    }

    /** @return list<Skin> the application skins of the signed-in identity, unique by id. */
    private function skins(Identity $identity): array
    {
        $skins = $this->definition->skins ? ($this->definition->skins)($identity) : [];
        if (!is_array($skins) || !array_is_list($skins)) throw new \UnexpectedValueException('61ade skins must be a list.');
        $ids = [];
        foreach ($skins as $skin) {
            if (!$skin instanceof Skin || isset($ids[$skin->id])) throw new \UnexpectedValueException('61ade skins must be unique Skin objects.');
            $ids[$skin->id] = true;
        }
        return $skins;
    }

    private function headers(): void
    {
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: same-origin');
        $this->contentSecurityPolicy();
    }

    private function contentSecurityPolicy(array $imageSources = [], array $connectSources = []): void
    {
        $images = implode(' ', ["'self'", 'data:', 'blob:', ...$imageSources]);
        $connections = implode(' ', array_filter([$this->definition->live->connectSource(), ...$connectSources]));
        $splash = Splash::source();
        $frames = $this->definition->frameSource();
        $frames = $frames === '' ? '' : " frame-src $frames;";
        header("Content-Security-Policy: default-src 'self'; script-src 'self' $splash; style-src 'self' 'unsafe-inline';"
            ." img-src $images; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' $connections;$frames"
            ." object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    }

    private function startSession(): void
    {
        $runtime = $this->definition->runtime;
        foreach ([$runtime, $runtime.'/sessions', $runtime.'/login'] as $directory) {
            // Keep inherited default ACL grants effective while excluding other users.
            if (!is_dir($directory) && !mkdir($directory, 0770, true) && !is_dir($directory)) {
                throw new \RuntimeException('Cannot create private runtime storage.');
            }
        }
        session_name($this->definition->sessionName);
        // Another session (AuthHandler) ran in this request: continue with the 61ade cookie only.
        if (session_id() !== '') {
            $cookie = $_COOKIE[$this->definition->sessionName] ?? null;
            session_id(is_string($cookie) && preg_match('/^[A-Za-z0-9,-]{22,256}$/D', $cookie) ? $cookie : session_create_id());
        }
        session_save_path($runtime.'/sessions');
        ini_set('session.gc_maxlifetime', (string) max($this->definition->sessionIdleTimeout, (int) ini_get('session.gc_maxlifetime')));
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        session_set_cookie_params([
            'lifetime' => $this->definition->sessionCookieLifetime,
            'path' => $this->definition->cookiePath,
            ...($this->definition->hostCookie() ? ['domain' => ''] : []),
            'secure' => $this->secure(),
            'httponly' => true,
            'samesite' => $this->definition->sameSite,
        ]);
        session_start();
        if (isset($_SESSION['lastSeen']) && time() - $_SESSION['lastSeen'] > $this->definition->sessionIdleTimeout) {
            $_SESSION = [];
            session_regenerate_id(true);
        }
        // Opt-in binding: a signed-in session from another address ends; a remembered login may restore it there.
        if ($this->definition->bindSessionToClientAddress && isset($_SESSION['identity'])
            && ($_SESSION['clientAddress'] ?? null) !== ($_SERVER['REMOTE_ADDR'] ?? '')) {
            $actor = (string) $_SESSION['identity'];
            $_SESSION = [];
            session_regenerate_id(true);
            $this->definition->workspace?->journal->record($actor, 'ui', 'session', 'client_address', '', 'rejected');
        }
        if ($this->definition->sessionCookieLifetime > 0) {
            $cookie = session_get_cookie_params();
            unset($cookie['lifetime']);
            setcookie(session_name(), session_id(), [...$cookie, 'expires' => time() + $this->definition->sessionCookieLifetime]);
        }
        $_SESSION['lastSeen'] = time();
        $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }

    private function currentIdentity(): ?Identity
    {
        $workspace = $this->definition->workspace;
        $actor = isset($_SESSION['identity']) ? $this->definition->identities->find($_SESSION['identity']) : null;
        if ($actor && $workspace && ($_SESSION['credentialVersion'] ?? 0) !== $workspace->version($actor->id)) {
            $actor = null;
        }
        if ($actor && $this->definition->authentication && !($_SESSION['loginSecurityEnabled'] ?? false)) {
            $actor = null;
        }
        if (!$actor) {
            unset($_SESSION['identity']);
            $security = $this->definition->authentication;
            $cookie = $_COOKIE[$this->rememberCookieName()] ?? '';
            if ($security && is_string($cookie) && $cookie !== '') {
                $restored = $security->remembered->restore($cookie, $this->definition->identities, $workspace);
                if ($restored) {
                    $actor = $restored['identity'];
                    $this->establishSession($actor, $restored['credentialVersion']);
                    $this->rememberCookie($restored['cookie'], $restored['expires']);
                } else {
                    $workspace?->journal->record('', 'ui', 'session', 'remember_restore', '', 'rejected');
                    $this->rememberCookie('', time() - 3600);
                }
            }
        }
        return $actor;
    }

    private function login(string $username): never
    {
        $workspace = $this->definition->workspace;
        $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
        try {
            $actor = PasswordAttempts::authenticate(
                $this->definition->runtime,
                $_SERVER['REMOTE_ADDR'] ?? '',
                $this->definition->identities,
                $username,
                $password,
            );
        } catch (Failure $error) {
            $workspace?->journal->record('', 'ui', 'session', 'login', '', 'rejected');
            throw $error;
        }
        if (!$actor) {
            $workspace?->journal->record('', 'ui', 'session', 'login', '', 'rejected');
            throw new Failure('Hibás felhasználónév vagy jelszó, illetve nem elérhető fiók.', 401);
        }
        $security = $this->definition->authentication;
        $remember = ($_POST['remember'] ?? '') === '1';
        if ($security && $security->needsConfirmation($actor)) {
            $binding = bin2hex(random_bytes(32));
            $pending = $this->inLocale($actor, fn() => $security->begin($actor, $remember, $binding));
            $_SESSION = ['csrf' => bin2hex(random_bytes(32)), 'lastSeen' => time(), 'loginBinding' => $binding, 'pendingLogin' => $pending];
            session_regenerate_id(true);
            $this->redirect();
        }
        $this->finishLogin($actor, $remember);
    }

    private function confirmation(string $action): never
    {
        $security = $this->definition->authentication;
        $pending = $_SESSION['pendingLogin'] ?? null;
        $binding = $_SESSION['loginBinding'] ?? '';
        if (!$security || !is_array($pending) || !is_string($binding)) {
            throw new Failure('Nincs megerősítésre váró belépés.', 401);
        }
        if ($action === 'cancel_login') {
            $security->cancel($pending['id'], $binding);
            $this->definition->workspace?->journal->record($pending['actor_id'], 'ui', 'authentication', 'email_cancel', '', 'success');
            unset($_SESSION['pendingLogin'], $_SESSION['loginBinding']);
            $this->redirect();
        }
        if ($action === 'resend_login') {
            $actor = $this->definition->identities->find($pending['actor_id']);
            if (!$actor || $pending['expires'] <= time()) {
                throw new Failure('A belépési kísérlet lejárt. Kezdd újra a bejelentkezést.', 401);
            }
            $_SESSION['pendingLogin'] = $this->inLocale($actor, fn() => $security->begin($actor, $pending['remember'], $binding, true));
            $this->redirect();
        }
        $code = is_string($_POST['code'] ?? null) ? $_POST['code'] : '';
        $result = $security->confirm($pending['id'], $code, $binding);
        $this->finishLogin($result['identity'], $result['remember'], $result['credentialVersion']);
    }

    private function passwordChange(string $action): never
    {
        $pending = $_SESSION['pendingPasswordChange'] ?? null;
        $accounts = $this->definition->accounts;
        if (!$accounts || !is_array($pending)) throw new Failure('Nincs folyamatban lévő jelszócsere.', 401);
        if ($action === 'cancel_password_change' || $pending['expires'] <= time()) {
            unset($_SESSION['pendingPasswordChange']);
            if ($action !== 'cancel_password_change') throw new Failure('A jelszócsere ideje lejárt. Jelentkezz be újra.', 401);
            $this->redirect();
        }
        $actor = $this->definition->identities->find($pending['actor_id']);
        if (!$actor) {
            unset($_SESSION['pendingPasswordChange']);
            throw new Failure('A fiók nem érhető el.', 401);
        }
        $accounts->completeForcedChange(
            $actor->id,
            is_string($_POST['new_password'] ?? null) ? $_POST['new_password'] : '',
            is_string($_POST['confirm_password'] ?? null) ? $_POST['confirm_password'] : '',
        );
        $this->finishLogin($actor, $pending['remember']);
    }

    private function finishLogin(Identity $actor, bool $remember, ?int $verifiedVersion = null, bool $external = false): never
    {
        // External sign-in does not use the password, so a pending temporary password does not block it.
        if (!$external && $this->definition->accounts?->mustChangePassword($actor->id)) {
            // No session, menu, API or remembered login until the temporary password is replaced.
            $_SESSION = ['csrf' => bin2hex(random_bytes(32)), 'lastSeen' => time(), 'pendingPasswordChange' => ['actor_id' => $actor->id, 'remember' => $remember, 'expires' => time() + 600]];
            session_regenerate_id(true);
            $this->redirect();
        }
        $this->establishSession($actor, $verifiedVersion);
        $workspace = $this->definition->workspace;
        $workspace?->journal->record($actor->id, 'ui', 'session', 'login', '', 'success');
        // The account's default language applies at sign-in; the selector may change it afterwards.
        $locale = $this->definition->accounts?->locale($actor->id);
        if ($locale !== null) $this->languageCookie($locale);
        $security = $this->definition->authentication;
        if ($security) {
            $old = $_COOKIE[$this->rememberCookieName()] ?? '';
            if (is_string($old)) $security->remembered->revoke($old);
            if ($remember) {
                $credential = $security->remembered->issue($actor->id, $_SESSION['credentialVersion'], $security->rememberDays);
                $this->rememberCookie($credential['cookie'], $credential['expires']);
            } else {
                $this->rememberCookie('', time() - 3600);
            }
        }
        $this->redirect();
    }

    private function establishSession(Identity $actor, ?int $verifiedVersion = null): void
    {
        $_SESSION = [
            'identity' => $actor->id,
            'csrf' => bin2hex(random_bytes(32)),
            'lastSeen' => time(),
            'credentialVersion' => $verifiedVersion ?? $this->definition->workspace?->version($actor->id) ?? 0,
            'loginSecurityEnabled' => $this->definition->authentication !== null,
        ];
        if ($this->definition->bindSessionToClientAddress) $_SESSION['clientAddress'] = $_SERVER['REMOTE_ADDR'] ?? '';
        session_regenerate_id(true);
    }

    /**
     * Audited tenant switch to one of the actor's memberships. A new CSRF token ends every request of pages still
     * showing the previous tenant; the reload clears lists, forms, caches and live subscriptions.
     */
    private function switchTenant(Identity $actor, \Blade\Tenancy\Tenancy $tenancy, mixed $choice): never
    {
        $journal = $this->definition->workspace->journal;
        if (!is_string($choice) || !$tenancy->member($actor->id, $choice)) {
            $journal->record($actor->id, 'ui', 'session', 'tenant_switch', is_string($choice) ? substr($choice, 0, 100) : '', 'rejected', tenant: $_SESSION['tenant'] ?? null);
            throw new Failure('Ez a tenant nem érhető el.', 403);
        }
        $previous = $_SESSION['tenant'] ?? null;
        $_SESSION['tenant'] = $choice;
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        $journal->record($actor->id, 'ui', 'session', 'tenant_switch', $choice, 'success', [], $previous !== null ? ['from' => $previous] : [], $choice);
        $this->redirect();
    }

    private function logout(?Identity $actor): never
    {
        $security = $this->definition->authentication;
        $cookie = $_COOKIE[$this->rememberCookieName()] ?? '';
        if ($security && is_string($cookie)) {
            $security->remembered->revoke($cookie);
            $this->rememberCookie('', time() - 3600);
        }
        $pending = $_SESSION['pendingLogin'] ?? null;
        if ($security && is_array($pending)) {
            $security->cancel($pending['id'], $_SESSION['loginBinding'] ?? '');
        }
        $this->definition->workspace?->journal->record($actor?->id ?? '', 'ui', 'session', 'logout', '', 'success');
        $_SESSION = [];
        session_regenerate_id(true);
        $this->redirect();
    }

    /** Hand-over from AuthHandler: 61ade admits only an enabled account with that exact address. */
    private function externalLogin(array $external): never
    {
        if (isset($external['notice'])) {
            $_SESSION['loginNotice'] = $external['notice'];
            $this->redirect();
        }
        try {
            $actor = $this->definition->oauth->admit($external['email']);
        } catch (Failure $failure) {
            $_SESSION['loginNotice'] = $failure->getMessage();
            $this->redirect();
        }
        $this->finishLogin($actor, $external['remember'], external: true);
    }

    /** Renders account-bound output (the sign-in mail) in the account's default language. */
    private function inLocale(Identity $actor, \Closure $render): mixed
    {
        $locale = $this->definition->accounts?->locale($actor->id);
        if ($locale === null || $locale === Translator::locale()) return $render();
        $previous = Translator::locale();
        Translator::configure($this->definition->languages, $locale);
        try {
            return $render();
        } finally {
            Translator::configure($this->definition->languages, $previous);
        }
    }

    /** A browser preference, no credential: stays `Lax` under `sameSite: 'Strict'` (docs/i18n.md). */
    private function languageCookie(string $locale): void
    {
        setcookie($this->definition->sessionName.'_language', $locale, ['expires'=>time()+31536000,'path'=>$this->definition->cookiePath,'secure'=>$this->secure(),'httponly'=>true,'samesite'=>'Lax']);
    }

    private function rememberCookieName(): string
    {
        return $this->definition->sessionName.'_remember';
    }

    private function secure(): bool
    {
        // FastCGI may pass an empty value on plain HTTP.
        return !empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off';
    }

    private function rememberCookie(string $value, int $expires): void
    {
        setcookie($this->rememberCookieName(), $value, [
            'expires' => $expires,
            'path' => $this->definition->cookiePath,
            'secure' => $this->secure(),
            'httponly' => true,
            'samesite' => $this->definition->sameSite,
        ]);
    }

    private function redirect(bool $signIn = false): never
    {
        header('Location: ./'.($signIn ? '?signin=1' : ''), true, 303);
        exit;
    }
}
