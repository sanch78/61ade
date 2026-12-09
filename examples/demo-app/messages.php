<?php
declare(strict_types=1);

use Blade\Feature\{Action, Context, Field, SqlResource, View, Workspace};

/**
 * Synthetic messages in folders (D14, FB-0296): the page `demo.message-list` (frontend/src/messages.ts) lists one folder
 * through a scoped ListView with its own filter dialog button and quick filters. `received_at` is a time-range field:
 * UTC `YYYY-MM-DD HH:MM:SS` (SQLite CURRENT_TIMESTAMP), filtered by a half-open UTC interval the page computes from the
 * browser's local day. `unread` is edited in its cell; `Üzenet érkezése` adds an unread message received now.
 */
function blade_demo_messages_register(Workspace $workspace): void
{
    $messages = new SqlResource('demo_messages', 'demo_messages', 'id', [
        new Field('folder', 'Mappa', 'select', required: true, options: ['inbox' => 'Beérkezett', 'archive' => 'Archívum']),
        new Field('subject', 'Tárgy', required: true, max: 160),
        new Field('sender', 'Feladó', required: true, max: 120),
        new Field('unread', 'Olvasatlan', 'checkbox', defaultValue: '1', column: ['editable' => true, 'width' => 120, 'align' => 'center']),
        new Field('received_at', 'Érkezett', max: 19, column: ['presentation' => 'demo.local-time', 'width' => 180], timeRange: true),
    ]);
    $messages->register($workspace->registry, 'Üzenetek', create: false, id: 'demo_messages', menu: false,
        sort: ['field' => 'received_at', 'direction' => 'desc'], emphasis: ['field' => 'unread', 'value' => '1', 'label' => 'Olvasatlan']);
    $workspace->registry->add(new Action('demo_messages', 'arrive', 'Üzenet érkezése', [], static function (Context $ctx): array {
        $ctx->db->prepare("INSERT INTO demo_messages(folder,subject,sender,unread,received_at) VALUES ('inbox',?,'demo@example.test',1,CURRENT_TIMESTAMP)")
            ->execute([\Blade\I18n\Translator::text('Új szintetikus üzenet')]);
        return [];
    }, write: true, collection: true, icon: 'bi bi-envelope-plus'));
    $workspace->registry->appendViewActions('demo_messages', ['arrive']);
    $workspace->registry->addView(new View('demo.message-list', 'demo.message-list', 'Üzenetek', resource: 'demo_messages', actions: ['list'],
        options: ['messages' => 'demo_messages'], group: 'Feature demó', icon: 'bi bi-envelope-paper',
        guide: 'Projektoldal egy mappára szűkített üzenetlistával (ListView scope). A saját eszköztár Szűrés… gombja a lista beépített szűrőablakát nyitja meg; az Olvasatlan kapcsoló és az Érkezés (Ma, Tegnap) egy-egy feltételt állít, a többit megtartja. A napot a böngésző helyi naptára adja, UTC-időszakként (a kezdet beleszámít, a vég nem), így az óraátállítás napja is pontos.'."\n\n".'Az Üzenet érkezése most érkezett olvasatlan üzenetet tesz a Beérkezett mappába; az Olvasatlan cella átállítása élőben kiveszi az üzenetet a szűrt listából.'."\n\n".'Keretrendszer-képességek: ListView openFilters, filters, setFilter és filter esemény; időszakszűrő (timeRange).'));
}

function blade_demo_messages_setup(PDO $db): void
{
    $db->exec('CREATE TABLE IF NOT EXISTS demo_messages(id INTEGER PRIMARY KEY AUTOINCREMENT, folder TEXT NOT NULL, subject TEXT NOT NULL, sender TEXT NOT NULL, unread INTEGER NOT NULL DEFAULT 1, received_at TEXT NOT NULL)');
    if ($db->query('SELECT COUNT(*) FROM demo_messages')->fetchColumn()) return;
    $insert = $db->prepare('INSERT INTO demo_messages(folder,subject,sender,unread,received_at) VALUES (?,?,?,?,?)');
    // Relative to the setup (a fresh seed shows today and yesterday), and around Budapest's 25-hour 2026-10-25, which
    // runs from 2026-10-24 22:00:00 to 2026-10-25 23:00:00 UTC.
    $ago = static fn(int $hours): string => gmdate('Y-m-d H:i:s', time() - $hours * 3600);
    foreach ([
        ['inbox', 'Heti jelentés', 'jelentes@example.test', 1, $ago(1)], ['inbox', 'Megbeszélés holnap', 'anna@example.test', 0, $ago(3)],
        ['inbox', 'Számla elkészült', 'szamla@example.test', 1, $ago(26)], ['inbox', 'Új hozzászólás', 'forum@example.test', 0, $ago(30)],
        ['inbox', 'Havi jelentés', 'jelentes@example.test', 1, $ago(80)], ['archive', 'Régi jelentés', 'jelentes@example.test', 0, $ago(5)],
        ['archive', 'Szerződés', 'jog@example.test', 1, $ago(28)],
        ['inbox', 'Óraátállítás előtti este', 'ora@example.test', 1, '2026-10-24 21:59:59'], ['inbox', 'Óraátállítás napja, éjfél', 'ora@example.test', 1, '2026-10-24 22:00:00'],
        ['inbox', 'Óraátállítás napja, késő este', 'ora@example.test', 1, '2026-10-25 22:30:00'], ['inbox', 'Óraátállítás utáni éjfél', 'ora@example.test', 1, '2026-10-25 23:00:00'],
    ] as $row) $insert->execute($row);
}
