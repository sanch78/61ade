<?php
declare(strict_types=1);

use Blade\Feature\{Action, Context, Field, SqlResource, Workspace};

/** Synthetic inbox: collection commands and ordinary bulk record actions share the native list toolbar. */
function blade_demo_inbox_register(Workspace $workspace): void
{
    $inbox = new SqlResource('demo_inbox', 'demo_inbox', 'id', [
        new Field('title', 'Értesítés', required: true, max: 120),
        new Field('seen', 'Látott', 'checkbox', defaultValue: '0'),
    ]);
    $inbox->register($workspace->registry, 'Beérkezett értesítések', group: 'Feature demó', selection: true, icon: 'bi bi-inbox',
        attention: ['filters' => ['seen' => '0'], 'tone' => 'primary', 'label' => '{count} új'],
        emphasis: ['field' => 'seen', 'value' => '0', 'label' => 'Új'],
        guide: 'Két új és egy látott értesítés. Az Összes látottnak jelölése a teljes postafiókra egyszer fut le, kijelölt sor nélkül is; a jelölések és a lista szűrője nem szűkítik. Csak akkor elérhető, ha a menü élő jelzése új értesítést számol. A Látottnak jelölés a kurzor sorára vagy a megjelölt sorokra hat.');
    $workspace->registry->add(new Action('demo_inbox', 'mark_seen', 'Látottnak jelölés', [], static function (Context $ctx, array $target): array {
        $ctx->db->prepare('UPDATE demo_inbox SET seen = 1 WHERE id = ?')->execute([$target['id']]);
        return [];
    }, resolve: $inbox->target(...), write: true, bulk: true, icon: 'bi bi-envelope-open'));
    $workspace->registry->add(new Action('demo_inbox', 'mark_all_seen', 'Összes látottnak jelölése', [], static function (Context $ctx): array {
        $count = $ctx->db->exec('UPDATE demo_inbox SET seen = 1 WHERE seen = 0');
        return ['audit' => ['changed' => $count]];
    }, write: true, collection: true, enabledWhen: 'attention', icon: 'bi bi-envelope-check'));
    $workspace->registry->appendViewActions('demo_inbox', ['mark_seen', 'mark_all_seen']);
}

function blade_demo_inbox_setup(PDO $db): void
{
    $db->exec('CREATE TABLE IF NOT EXISTS demo_inbox(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)');
    if (!$db->query('SELECT COUNT(*) FROM demo_inbox')->fetchColumn()) {
        $insert = $db->prepare('INSERT INTO demo_inbox(title,seen) VALUES (?,?)');
        foreach ([['Új hozzászólás', 0], ['Elkészült az összesítő', 0], ['Korábban elolvasott értesítés', 1]] as $row) $insert->execute($row);
    }
}
