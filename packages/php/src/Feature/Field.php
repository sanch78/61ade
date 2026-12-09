<?php

declare(strict_types=1);

namespace Blade\Feature;

use Closure;
use InvalidArgumentException;

final readonly class Field
{
    /** Theme tones of a select value (`column.tones`, FB-0212): the calendar's and the menu attention's together. */
    public const TONES = ['primary', 'secondary', 'success', 'warning', 'danger'];
    /**
     * Places of a long text outside every section in cards and details (`column.placement`, FB-0225): `end` (the default)
     * below all groups across the width, `row` at its declaration place among the groups across the width, `group` at
     * that place as a group of its own, one column wide, titled by its label.
     */
    public const PLACEMENTS = ['end', 'row', 'group'];

    public function __construct(
        public string $name,
        public string $label,
        public string $type = 'text',
        public bool $required = false,
        public int $max = 255,
        public array|Closure $options = [],
        public bool $secret = false,
        public array $validation = [],
        public array $column = [],
        public ?string $defaultValue = null,
        public bool $bulk = false,
        /**
         * Type `file` only. A file manager reference: ['resource' => file manager resource, 'mount' => mount key,
         * 'folder' => optional path below the mount, 'accept' => MIME classes]. A file in the project's own storage
         * (FB-0167): ['upload' => 'resource.action' with an UploadPolicy, whose handler stores the bytes and returns
         * ['id' => token], 'get' => optional 'resource.action', a GET action streaming the file whose id is the value,
         * 'accept' => MIME classes]; the record action's handler receives the token and commits the file with the record.
         * 'multiple' => 2–20 (FB-0181) makes a stored field hold that many files at most: its value is the comma-joined
         * list of tokens and file ids (each new token is checked against its upload claim), shown as an upload queue.
         */
        public ?array $file = null,
        /**
         * A project field type (`app.fieldTypes`, docs/toolkit.md#registries) that renders this field in forms, grid and
         * card editors and displays: a dotted name; the server still validates the value by $type.
         */
        public ?string $editor = null,
        /**
         * Conditional field: `['field' => f, 'in' => [values]]`. The field takes part only while the field f of the same
         * record (the submitted value, else the stored one) holds one of the values: forms show it only then, and the
         * server validates it only then; otherwise a save that sends f or this field stores it empty.
         */
        public ?array $visibleWhen = null,
        /**
         * Exclusive choice: field names of the same record that a value of this field stores empty (each field of
         * the choice names the others). Forms empty them as soon as this field gets a value; the server stores them
         * empty on every save that sends this field with a value (form, cell, bulk, API) and rejects a save that sends
         * both with a value.
         */
        public array $clears = [],
        /**
         * A scope key only (FB-0166): a list can be scoped on the field (`ListView` `scope`, the list protocol's
         * `scope`), but no list surface offers it: no column, details, filter, sort or search. A text, number, select
         * or checkbox field without a column presentation, not secret. Presentation and query surface only: the field
         * ACL, the tenant and the value checks still apply to the scope, and the record still carries the value.
         */
        public bool $scopeOnly = false,
        /**
         * A field section (FB-0172, FB-0177): its plain-text, translatable label. The fields with the same label form one
         * framed section of the action forms, at the place of its first field, and one group of the cards and details.
         * A collapsible section starts closed unless one of its fields holds a value or an error. Presentation only:
         * closed fields are still submitted and validated.
         */
        public ?string $section = null,
        /**
         * false: the section is fixed, always open with a plain heading instead of a disclosure (FB-0177). Every field of
         * one section declares the same value (Registry refuses a mix). Only with $section.
         */
        public bool $sectionCollapsible = true,
        /**
         * The field is its section's whole content (a textarea or a file field, the only field of its section): the
         * section's header names it instead of its own label (still its accessible name) and carries its required
         * mark; in an accordion form the textarea is the open section's body and a file field's drop area fills it.
         */
        public bool $sectionFill = false,
        /**
         * A form row (FB-0196): consecutive fields of one section with the same key share one row of the action forms,
         * side by side; a field without a row takes the full width. The row stacks into one column where the form is
         * narrower than its shares need. A key `[a-z][a-z0-9_]*`, never shown; not on a section-filling field.
         */
        public ?string $row = null,
        /** The field's share of its row's width, 1–3 (default 1). Only with $row. */
        public int $rowWidth = 1,
        /**
         * Conditional section (FB-0240): `['field' => f, 'in' => [values]]`, like `visibleWhen`, for the whole section of
         * the field; every field of one section declares the same condition (Registry refuses a mix). While it does not
         * hold, forms hide the section (header, frame and fields) and the server neither validates nor stores its fields:
         * their stored values stay as they are. Only with $section, never with $visibleWhen.
         */
        public ?array $sectionVisibleWhen = null,
        /**
         * A time-range filter (FB-0296): the text field holds UTC instants as `YYYY-MM-DD HH:MM:SS` (an SQL DATETIME in
         * UTC, or text in that form), and a list filters it by a half-open interval instead of by its text: the filter
         * value `<start>/<end>`, two UTC instants `YYYY-MM-DDTHH:MM:SS[.fff]Z`, matches start ≤ value < end. The header
         * filters and the filter dialog offer no input for it; a project sets it (`ListView.setFilter`). Not secret,
         * scope-only, media or an image; a declaration's fixed filter (attention, count fields) cannot name it.
         */
        public bool $timeRange = false,
    ) {
        if (!preg_match('/^[a-z][a-z0-9_]*$/D', $name)
            || !in_array($type, ['text', 'password', 'number', 'select', 'multiselect', 'textarea', 'checkbox', 'date', 'file'], true)
            || $max < 1 || ($type === 'date' && ($max < 10 || $secret))) {
            throw new InvalidArgumentException('Invalid field definition.');
        }
        if ($timeRange && ($type !== 'text' || $secret || $scopeOnly || $max < 19 || isset($column['media']) || ($column['presentation'] ?? null) === 'image')) {
            throw new InvalidArgumentException('A time-range field is a text field of at least 19 characters, not secret, scope-only, media or an image: '.$name);
        }
        if ($scopeOnly && ($secret || !in_array($type, ['text', 'number', 'select', 'checkbox'], true) || $column !== [] || $file !== null || $editor !== null || $bulk)) {
            throw new InvalidArgumentException('A scope-only field is a text, number, select or checkbox field without a column presentation.');
        }
        // `file`: the value is a file id of that file manager's mount; the column is a media column of that resource.
        if (($type === 'file') !== ($file !== null)) throw new InvalidArgumentException('File settings belong to file fields only.');
        // A file in the project's storage: the value is the upload's token, then the project's own file id; a form field only.
        if ($file !== null && array_key_exists('upload', $file)) {
            $accept = $file['accept'] ?? null;
            if (array_diff(array_keys($file), ['upload', 'get', 'accept', 'multiple']) || (array_key_exists('multiple', $file) && (!is_int($file['multiple']) || $file['multiple'] < 2 || $file['multiple'] > 20)) || !self::actionReference($file['upload']) || (array_key_exists('get', $file) && !self::actionReference($file['get']))
                || !is_array($accept) || !$accept || !array_is_list($accept) || array_filter($accept, static fn($class) => !is_string($class) || !preg_match('/^[a-z]{1,32}$/D', $class)) || count(array_unique($accept)) !== count($accept)
                || $secret || array_diff(array_keys($column), ['width', 'minWidth', 'maxWidth', 'align', 'secondary', 'details']) || $bulk) {
                throw new InvalidArgumentException('Invalid stored file field.');
            }
        } elseif ($file !== null) {
            $folder = $file['folder'] ?? '';
            $accept = $file['accept'] ?? null;
            if (array_diff(array_keys($file), ['resource', 'mount', 'folder', 'accept'])
                || !is_string($file['resource'] ?? null) || !preg_match('/^[a-z][a-z0-9_.-]*$/D', $file['resource'])
                || !is_string($file['mount'] ?? null) || !preg_match('/^[a-z][a-z0-9_-]{0,63}$/D', $file['mount'])
                || !is_string($folder) || ($folder !== '' && (count(explode('/', $folder)) > 32 || array_filter(explode('/', $folder), static fn($segment) => UploadPolicy::invalidName($segment) !== null)))
                || !is_array($accept) || !$accept || !array_is_list($accept) || array_filter($accept, static fn($class) => !is_string($class) || !preg_match('/^[a-z]{1,32}$/D', $class)) || count(array_unique($accept)) !== count($accept)
                || $secret || isset($column['media']) || isset($column['presentation']) || ($column['editable'] ?? false) || $bulk) {
                throw new InvalidArgumentException('Invalid file field.');
            }
        }
        foreach ($column as $property => $value) {
            if (!in_array($property, ['width', 'minWidth', 'maxWidth', 'align', 'editable', 'secondary', 'details', 'tooltip', 'media', 'presentation', 'imageBase', 'image_base', 'altOf', 'alt_of', 'cardLines', 'card_lines', 'detailsWidth', 'details_width', 'tones', 'placement'], true)
                || match ($property) {
                    'editable', 'secondary', 'details', 'tooltip' => !is_bool($value),
                    'align' => !in_array($value, ['left', 'center', 'right'], true),
                    'media' => !is_string($value) || !preg_match('/^[a-z][a-z0-9_.-]*$/D', $value),
                    // `icon`, `image` or a project presentation (`app.presentations`): a dotted name the browser resolves.
                    'presentation' => !is_string($value) || (!in_array($value, ['icon', 'image'], true) && !self::projectName($value)),
                    'imageBase', 'image_base' => !is_string($value) || !preg_match('~^(?:/|(?:\.\./)*)?[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*/$~D', $value),
                    'altOf', 'alt_of' => !is_string($value) || !preg_match('/^[a-z][a-z0-9_]*$/D', $value),
                    // Lines of a long text in a card (FB-0177): 0 shows all of it, default 4; textarea fields only (below).
                    'cardLines', 'card_lines' => !is_int($value) || $value < 0 || $value > 50,
                    // Width of a media field's image in the record details (FB-0218); media fields only (below).
                    'detailsWidth', 'details_width' => !is_int($value) || $value < 160 || $value > 800,
                    // Place of a long text outside the sections in cards and details (FB-0225); long texts only (below).
                    'placement' => !in_array($value, self::PLACEMENTS, true),
                    // Value tones (FB-0212): option key => theme tone, checked against the options below.
                    'tones' => !is_array($value) || !$value || count($value) > 50 || array_filter($value, static fn($tone) => !in_array($tone, self::TONES, true)),
                    default => !is_int($value) || $value < 1 || $value > 10000,
                }) {
                throw new InvalidArgumentException('Invalid field column presentation.');
            }
        }
        // `media`: the value is a file id of that registered MediaSource; `presentation: icon`: the value is an icon class, options name it.
        if (isset($column['media']) && ($secret || !in_array($type, ['text', 'number', 'select'], true) || ($column['editable'] ?? false) || isset($column['presentation']))) throw new InvalidArgumentException('Media columns need a readable, non-editable text, number or select field.');
        $image = ($column['presentation'] ?? null) === 'image';
        if (!$image && array_intersect_key($column, ['imageBase' => 1, 'image_base' => 1, 'altOf' => 1, 'alt_of' => 1])) throw new InvalidArgumentException('Image options need presentation image.');
        // `presentation: image`: the value is a static image file name below the page-relative `imageBase`; no file manager, no ACL.
        if ($image && ($secret || $type !== 'text' || ($column['editable'] ?? false) || isset($column['media']) || $options !== [] || $file !== null
            || count(array_intersect_key($column, ['imageBase' => 1, 'image_base' => 1])) !== 1 || count(array_intersect_key($column, ['altOf' => 1, 'alt_of' => 1])) > 1)) {
            throw new InvalidArgumentException('Image columns need a readable, non-editable text field with one imageBase and no options.');
        }
        // `tones`: a select value is drawn as a label in that theme tone; its text stays visible, so colour is never the only signal.
        if (isset($column['tones']) && ($secret || $type !== 'select' || isset($column['presentation']) || isset($column['media']) || $editor !== null || !is_array($options)
            || array_diff(array_map('strval', array_keys($column['tones'])), array_map('strval', array_keys($options))))) {
            throw new InvalidArgumentException('Value tones need a select field with static options naming every toned value, without a presentation, media or editor.');
        }
        $icon = ($column['presentation'] ?? null) === 'icon';
        if ($icon && ($secret || !in_array($type, ['text', 'select'], true) || ($column['editable'] ?? false))) throw new InvalidArgumentException('Icon columns need a readable, non-editable text or select field.');
        if ($icon && (!is_array($options) || !$options || array_filter(array_keys($options), static fn($class) => !is_string($class) || trim($class) === '') || array_filter($options, static fn($label) => !is_string($label) || trim($label) === ''))) throw new InvalidArgumentException('Icon columns need static options naming every icon class.');
        // A project presentation only displays a readable value; its field stays editable like any other.
        if (isset($column['presentation']) && !$icon && !$image && ($secret || $type === 'password')) throw new InvalidArgumentException('Project presentations need a readable, non-secret field.');
        if ($editor !== null && (!self::projectName($editor) || $secret || in_array($type, ['password', 'file'], true) || isset($column['media']))) throw new InvalidArgumentException('Field editors need a dotted project field type name on a non-secret, non-password, non-file, non-media field.');
        if ($visibleWhen !== null && (!self::condition($visibleWhen, $name) || ($column['editable'] ?? false) || $bulk || $secret || $type === 'file')) {
            throw new InvalidArgumentException('Invalid conditional field: '.$name);
        }
        // A field of a conditional section follows its section alone: no condition of its own (FB-0240).
        if ($sectionVisibleWhen !== null && (!self::condition($sectionVisibleWhen, $name) || $section === null || $visibleWhen !== null || ($column['editable'] ?? false) || $bulk || $secret || $type === 'file')) {
            throw new InvalidArgumentException('Invalid field of a conditional section (a section field without its own visibleWhen, not grid-editable, bulk, secret or a file): '.$name);
        }
        if (!array_is_list($clears) || count($clears) > 10 || count(array_unique($clears)) !== count($clears) || ($secret && $clears)
            || array_filter($clears, static fn($other) => !is_string($other) || !preg_match('/^[a-z][a-z0-9_]*$/D', $other) || $other === $name)) {
            throw new InvalidArgumentException('Invalid exclusive field: '.$name);
        }
        if (($section !== null && (trim($section) === '' || strlen($section) > 100 || preg_match('/[\x00-\x1f\x7f]/', $section))) || ($section === null && !$sectionCollapsible)) throw new InvalidArgumentException('Invalid field section: '.$name);
        if ($sectionFill && ($section === null || !in_array($type, ['textarea', 'file'], true) || $editor !== null)) throw new InvalidArgumentException('A section-filling field is a textarea or file field of a section, without an editor: '.$name);
        if (($row !== null && (!preg_match('/^[a-z][a-z0-9_]{0,63}$/D', $row) || $sectionFill)) || $rowWidth < 1 || $rowWidth > 3 || ($row === null && $rowWidth !== 1)) throw new InvalidArgumentException('Invalid form row: '.$name);
        if (count(array_intersect_key($column, ['cardLines' => 1, 'card_lines' => 1])) > ($type === 'textarea' ? 1 : 0)) throw new InvalidArgumentException('Card lines belong to one textarea column option.');
        if (count(array_intersect_key($column, ['detailsWidth' => 1, 'details_width' => 1])) > (isset($column['media']) || is_string($file['resource'] ?? null) ? 1 : 0)) throw new InvalidArgumentException('A details width belongs to one media column option.');
        // A long text is a textarea without its own display (no presentation, no editor); sectioned fields follow their section.
        if (isset($column['placement']) && ($type !== 'textarea' || isset($column['presentation']) || $editor !== null || $section !== null)) throw new InvalidArgumentException('A placement belongs to a long text (a textarea without a presentation or editor) outside every section: '.$name);
        if (($column['editable'] ?? false) && ($secret || $type === 'password')) throw new InvalidArgumentException('Secret fields cannot be edited in a grid.');
        if (($column['editable'] ?? false) && $type === 'multiselect') throw new InvalidArgumentException('Multiple choices are edited on the form, not in a grid cell.');
        if ($type === 'checkbox' && $defaultValue !== null && !in_array($defaultValue, ['0', '1'], true)) {
            throw new InvalidArgumentException('Invalid checkbox default.');
        }
        ValidationRules::check($validation);
        if (($validation['min_length'] ?? 0) > $max) {
            throw new InvalidArgumentException('Minimum field length exceeds maximum.');
        }
    }

    public function validate(mixed $value, ?Context $context = null, array $values = []): string
    {
        if ($this->type === 'checkbox' && is_bool($value)) $value = (int) $value;
        // Multiple choices (and several stored files) travel as a list or as one comma-separated string; keys and tokens never contain commas.
        if (($this->type === 'multiselect' || $this->multiple() > 1) && is_array($value)) {
            if (!array_is_list($value) || array_filter($value, static fn($item) => !is_string($item))) $this->reject('Hibás érték.');
            $value = implode(',', $value);
        }
        if (!is_string($value) && !is_int($value)) {
            $this->reject('Hibás érték.');
        }
        $value = $this->secret ? (string) $value : trim((string) $value);
        if (str_contains($value, "\0") || preg_match('//u', $value) !== 1) {
            $this->reject('Hibás szöveges érték.');
        }
        $error = ValidationRules::error($this, $value, $values);
        if ($error !== null) {
            $this->reject($error);
        }
        // A file id; that it is a live, readable file of the declared mount and class is checked by the executor (FileSource).
        // A stored file's value is an opaque token or project file id; the executor checks a new token's upload claim.
        if ($value !== '' && $this->type === 'file') {
            // Several stored files: distinct tokens or file ids, at most `multiple` of them.
            $items = $this->multiple() > 1 ? array_map('trim', explode(',', $value)) : [$value];
            if (array_filter($items, fn($item) => !preg_match($this->stored() ? '/^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/D' : '/^[1-9][0-9]{0,17}$/D', $item)) || count(array_unique($items)) !== count($items)) {
                $this->reject('A kiválasztott fájl nem érhető el.');
            }
            if (count($items) > $this->multiple()) $this->reject(\Blade\I18n\Translator::text('Legfeljebb {count} fájl adható meg.', ['count' => $this->multiple()]));
            $value = implode(',', $items);
        }
        if ($value !== '' && ($this->column['presentation'] ?? null) === 'image' && !self::imageFile($value)) {
            $this->reject('Érvénytelen képfájlnév.');
        }
        // `date`: a calendar date `YYYY-MM-DD`; forms and grid cells edit it with the native Suite date picker.
        if ($value !== '' && $this->type === 'date' && !self::date($value)) {
            $this->reject('Érvényes dátum szükséges (ÉÉÉÉ-HH-NN).');
        }
        if ($value !== '' && $this->type === 'number' && !preg_match('/^\d+$/D', $value)) {
            $this->reject('Nemnegatív egész szám szükséges.');
        }
        if ($this->type === 'checkbox' && !in_array($value, ['0', '1'], true)) {
            $this->reject('Csak 0 vagy 1 érték adható meg.');
        }
        if ($this->type === 'select' && $value !== '' && !array_key_exists($value, $this->choices($context))) {
            $this->reject('Válassz az engedélyezett értékekből.');
        }
        if ($this->type === 'multiselect' && $value !== '') {
            $items = array_map('trim', explode(',', $value));
            $choices = $this->choices($context);
            if (in_array('', $items, true) || count(array_unique($items)) !== count($items) || array_diff($items, array_map('strval', array_keys($choices)))) {
                $this->reject('Válassz az engedélyezett értékekből.');
            }
            $value = implode(',', $items);
        }
        return $value;
    }

    /**
     * Whether the field takes part for the record values $values: its `visibleWhen` and its section's
     * `sectionVisibleWhen` hold (always without them). A boolean value counts as "1"/"0", as in the browser.
     */
    public function active(array $values): bool
    {
        foreach ([$this->visibleWhen, $this->sectionVisibleWhen] as $when) {
            if ($when === null) continue;
            $value = $values[$when['field']] ?? '';
            if (!in_array(is_bool($value) ? ($value ? '1' : '0') : (string) $value, $when['in'], true)) return false;
        }
        return true;
    }

    /** A condition `{field, in}` of the field $name: another field name, 1–50 distinct strings of at most 255 bytes. */
    private static function condition(array $when, string $name): bool
    {
        return !array_diff(array_keys($when), ['field', 'in']) && is_string($when['field'] ?? null) && preg_match('/^[a-z][a-z0-9_]*$/D', $when['field']) === 1
            && $when['field'] !== $name && is_array($when['in'] ?? null) && $when['in'] && array_is_list($when['in']) && count($when['in']) <= 50
            && !array_filter($when['in'], static fn($value) => !is_string($value) || strlen($value) > 255) && count(array_unique($when['in'])) === count($when['in']);
    }

    /** A `file` field whose bytes the project stores itself (`file.upload`), not a file manager reference. */
    public function stored(): bool
    {
        return $this->file !== null && isset($this->file['upload']);
    }

    /** How many files the field holds at most: a stored field's `multiple`, otherwise 1. */
    public function multiple(): int
    {
        return $this->stored() ? ($this->file['multiple'] ?? 1) : 1;
    }

    /** [resource, action] of a stored file field's `upload` or `get` reference ('resource.action', split at the last dot). */
    public function fileAction(string $key): ?array
    {
        $reference = $this->stored() ? ($this->file[$key] ?? null) : null;
        if (!is_string($reference)) return null;
        $dot = strrpos($reference, '.');
        return [substr($reference, 0, $dot), substr($reference, $dot + 1)];
    }

    /** 'resource.action': a resource name, a dot, an action name (no leading `__`). */
    private static function actionReference(mixed $reference): bool
    {
        return is_string($reference) && preg_match('/^[a-z][a-z0-9_.-]*\.[a-z][a-z0-9_]*$/D', $reference) === 1;
    }

    /**
     * The resource whose records a select field's options are when a Lookup supplies them (JSON `options_lookup`, PHP
     * `$lookup->options(...)`), else null. A record view's `parent` field with such options must name a view of that
     * resource (Registry::checkViews()).
     */
    public function references(): ?string
    {
        $lookup = $this->type === 'select' && $this->options instanceof Closure ? (new \ReflectionFunction($this->options))->getClosureThis() : null;
        return $lookup instanceof Lookup ? $lookup->resource : null;
    }

    /** MediaSource resource of the column: `column.media`, or the file manager of a `file` field. */
    public function media(): ?string
    {
        return $this->column['media'] ?? $this->file['resource'] ?? null;
    }

    /** Whether the field presents its text value as a static image (`column.presentation: image`). */
    public function image(): bool
    {
        return ($this->column['presentation'] ?? null) === 'image';
    }

    /** A project registry name (`[a-z][a-z0-9_.-]*` containing a dot, docs/toolkit.md#registries). */
    public static function projectName(mixed $name): bool
    {
        return is_string($name) && str_contains($name, '.') && preg_match('/^[a-z][a-z0-9_.-]*$/D', $name) === 1;
    }

    /** A real calendar date `YYYY-MM-DD`. */
    public static function date(mixed $value): bool
    {
        return is_string($value) && preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $value, $m) === 1 && checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
    }

    /**
     * The bounds of a time-range filter value `<start>/<end>` (two UTC instants `YYYY-MM-DDTHH:MM:SS[.fff]Z`) in the
     * stored form `YYYY-MM-DD HH:MM:SS`, as `[from, to]` with from < to; null for anything else. Stored values have whole
     * seconds, so a fraction rounds a bound up to the next second: start ≤ value and value < end stay exact.
     */
    public static function timeRange(mixed $value): ?array
    {
        if (!is_string($value) || strlen($value) > 64) return null;
        $bounds = $instants = [];
        foreach (explode('/', $value, 3) as $instant) {
            if (preg_match('/^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}:[0-9]{2}:[0-9]{2})(?:\.([0-9]{1,3}))?Z$/D', $instant, $m) !== 1) return null;
            $time = \DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $m[1].' '.$m[2], new \DateTimeZone('UTC'));
            if ($time === false || $time->format('Y-m-d H:i:s') !== $m[1].' '.$m[2]) return null;
            $fraction = str_pad($m[3] ?? '', 3, '0');
            $instants[] = $m[1].' '.$m[2].'.'.$fraction;
            $bound = ($fraction === '000' ? $time : $time->modify('+1 second'))->format('Y-m-d H:i:s');
            // A fraction of 9999-12-31 23:59:59 would round past the last instant of the stored form.
            if (strlen($bound) !== 19) return null;
            $bounds[] = $bound;
        }
        // The instants as given are ordered; rounded bounds may meet (an interval without a whole second matches nothing).
        return count($bounds) === 2 && $instants[0] < $instants[1] ? $bounds : null;
    }

    /** A single image file name: letters, digits, `-`, `_`, `.`; no path, no `..`, no scheme, no leading dot; png, jpg, jpeg, webp, gif or svg. */
    public static function imageFile(mixed $value): bool
    {
        return is_string($value) && strlen($value) <= 255 && !str_contains($value, '..')
            && preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|jpe?g|webp|gif|svg)$/Di', $value) === 1;
    }

    public function reject(string $message): never
    {
        throw new Failure(\Blade\I18n\Translator::text($this->label).': '.\Blade\I18n\Translator::text($message), 400, [$this->name => $message]);
    }

    private function choices(?Context $context): array
    {
        if ($this->type === 'checkbox' && $this->options === []) return ['0' => 'Nem', '1' => 'Igen'];
        return $this->options instanceof Closure
            ? ($context ? ($this->options)($context) : [])
            : $this->options;
    }

    public function metadata(?Context $context = null): array
    {
        return [
            'name' => $this->name,
            'label' => \Blade\I18n\Translator::text($this->label),
            'type' => $this->type,
            'required' => $this->required,
            'max' => $this->max,
            'options' => $this->options instanceof Closure ? $this->choices($context) : array_map(\Blade\I18n\Translator::text(...), $this->choices($context)),
            'secret' => $this->secret,
            // Browser spelling of the rules (`minLength`, `matchesField`); the server validates with the declared ones.
            'validation' => (object) ViewMetadata::camel(\Blade\I18n\Translator::presentation($this->validation)),
            'defaultValue' => $this->defaultValue,
            'bulk' => $this->bulk,
            // Workspace adds the resolved folder, the upload policy and the actor's upload right; the folder path stays server-side.
            ...($this->file !== null ? ['file' => $this->stored()
                ? ['upload' => ['resource' => $this->fileAction('upload')[0], 'action' => $this->fileAction('upload')[1]], 'get' => ($get = $this->fileAction('get')) ? ['resource' => $get[0], 'action' => $get[1]] : null, 'accept' => $this->file['accept'], ...($this->multiple() > 1 ? ['multiple' => $this->multiple()] : [])]
                : ['resource' => $this->file['resource'], 'mount' => $this->file['mount'], 'accept' => $this->file['accept']]] : []),
            ...($this->editor !== null ? ['editor' => $this->editor] : []),
            ...($this->visibleWhen !== null ? ['visibleWhen' => $this->visibleWhen] : []),
            ...($this->clears ? ['clears' => $this->clears] : []),
            ...$this->sectionMetadata(),
            // The form's presentation only: cards and details show a conditional section's group as stored.
            ...($this->sectionVisibleWhen !== null ? ['sectionVisibleWhen' => $this->sectionVisibleWhen] : []),
            // The form's presentation only; columns carry the section alone.
            ...($this->sectionFill ? ['sectionFill' => true] : []),
            ...$this->rowMetadata(),
            ...($this->timeRange ? ['timeRange' => true] : []),
        ];
    }
    /** The wire form of the form row: `row` and `rowWidth` when it is not 1. */
    public function rowMetadata(): array
    {
        return $this->row === null ? [] : ['row' => $this->row, ...($this->rowWidth !== 1 ? ['rowWidth' => $this->rowWidth] : [])];
    }
    /** The wire form of the section: `section` (translated label), `sectionCollapsible: false` for a fixed one. */
    public function sectionMetadata(): array
    {
        return $this->section === null ? [] : ['section' => \Blade\I18n\Translator::text($this->section), ...($this->sectionCollapsible ? [] : ['sectionCollapsible' => false])];
    }
    /**
     * Refuses $fields where one section label is declared both collapsible and fixed, a section-filling field shares its
     * section, or a form row is not one run of at most 4 consecutive fields of one section (FB-0196). A conditional
     * section (FB-0240) has one condition on all its fields; its condition field, when among $fields, is outside it and
     * unconditional, and a checkbox condition holds "0"/"1". $declared: the resource's own fields, where a row also needs
     * 2 fields (an action's fields may keep one field of a row) and a section's condition field must be one of them.
     */
    public static function checkSections(array $fields, bool $declared = false): void
    {
        $seen = $count = $fill = $rows = $when = [];
        $known = [];
        foreach ($fields as $field) if ($field instanceof self) $known[$field->name] = $field;
        foreach ($known as $field) {
            if ($field->section === null) continue;
            if (array_key_exists($field->section, $when) && $when[$field->section] !== $field->sectionVisibleWhen) throw new InvalidArgumentException('Every field of a section declares the same section condition: '.$field->section);
            $when[$field->section] = $field->sectionVisibleWhen;
            $condition = $field->sectionVisibleWhen;
            if ($condition === null) continue;
            $controller = $known[$condition['field']] ?? null;
            if ($controller === null && $declared) throw new InvalidArgumentException('A section condition names an unknown field: '.$field->section);
            if ($controller !== null && ($controller->section === $field->section || $controller->visibleWhen !== null || $controller->sectionVisibleWhen !== null)) throw new InvalidArgumentException('A section condition names a field outside its section that is not conditional itself: '.$field->section);
            if ($controller?->type === 'checkbox' && array_diff($condition['in'], ['0', '1'])) throw new InvalidArgumentException('A checkbox section condition holds "0" or "1": '.$field->section);
        }
        $previous = null;
        foreach ($fields as $field) {
            if (!$field instanceof self) continue;
            if ($field->row !== null) {
                $run = $previous !== null && $previous->row === $field->row;
                if ((isset($rows[$field->row]) && !$run) || ($run && $previous->section !== $field->section)) throw new InvalidArgumentException('A form row is one run of consecutive fields of one section: '.$field->row);
                if (($rows[$field->row] = ($rows[$field->row] ?? 0) + 1) > 4) throw new InvalidArgumentException('A form row holds at most 4 fields: '.$field->row);
            }
            $previous = $field;
            if ($field->section === null) continue;
            if (($seen[$field->section] ?? $field->sectionCollapsible) !== $field->sectionCollapsible) throw new InvalidArgumentException('Field section declared both collapsible and fixed: '.$field->section);
            $seen[$field->section] = $field->sectionCollapsible;
            $count[$field->section] = ($count[$field->section] ?? 0) + 1;
            if ($field->sectionFill) $fill[$field->section] = true;
        }
        foreach ($fill as $section => $_) if ($count[$section] > 1) throw new InvalidArgumentException('A section-filling field is the only field of its section: '.$section);
        if ($declared) foreach ($rows as $row => $size) if ($size < 2) throw new InvalidArgumentException('A form row holds at least 2 fields: '.$row);
    }
}
