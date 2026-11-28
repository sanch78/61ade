<?php
declare(strict_types=1);
namespace Blade\Navigation;

use Blade\Feature\Field;
use Blade\I18n\Translator;
use Blade\Shell\Identity;

/** Application-owned choices and current selection of a menu-row selector; visibility is evaluated server-side. */
final readonly class MenuSelect
{
    public function __construct(
        public string $id,
        /** Ordered choices; only their IDs and translated labels reach the browser. @var list<array{id:string,label:string}> */
        public array $options,
        public string $value,
        public ?\Closure $visible = null,
    ) {
        if (!Field::projectName($id) || strlen($id) > 100) throw new \InvalidArgumentException('A menu selector needs a name with a project prefix: '.$id);
        if (!array_is_list($options) || !$options) throw new \InvalidArgumentException('Menu selector options must be a nonempty list: '.$id);
        $seen = [];
        foreach ($options as $option) {
            if (!is_array($option) || count($option) !== 2 || !self::text($option['id'] ?? null, 100) || !self::text($option['label'] ?? null, 80)
                || isset($seen[$option['id']])) throw new \InvalidArgumentException('Menu selector options require unique IDs and valid labels: '.$id);
            $seen[$option['id']] = true;
        }
        if (!isset($seen[$value])) throw new \InvalidArgumentException('Menu selector value must name an option: '.$id);
    }

    public function project(Identity $actor): ?array
    {
        if ($this->visible && !($this->visible)($actor)) return null;
        return ['id' => $this->id, 'options' => array_map(static fn(array $option): array => ['id' => $option['id'], 'label' => Translator::text($option['label'])], $this->options), 'value' => $this->value];
    }

    private static function text(mixed $value, int $limit): bool
    {
        return is_string($value) && trim($value) !== '' && strlen($value) <= $limit && preg_match('//u', $value) === 1 && !preg_match('/[\x00-\x1f\x7f]/', $value);
    }
}
