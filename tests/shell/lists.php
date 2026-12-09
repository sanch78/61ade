<?php
declare(strict_types=1);
require dirname(__DIR__,2).'/examples/demo-app/vendor/autoload.php';
use Blade\Feature\{Registry,SqlResource,Field,Workspace,Context,ViewLayout,Failure};
use Blade\Shell\Identity;
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);Blade\Access\Schema::install($db);
$db->exec('CREATE TABLE records (record_id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id TEXT,title TEXT,category TEXT)');$db->beginTransaction();$insert=$db->prepare('INSERT INTO records(owner_id,title,category) VALUES (?,?,?)');
for($i=1;$i<=5000;$i++)$insert->execute([$i%2?'1':'2','Record '.$i,$i%3?'A':'B']);$db->commit();
$registry=new Registry();(new SqlResource('records','records','record_id',[new Field('title','Title'),new Field('category','Category','select',options:['A'=>'A','B'=>'B'])],'owner_id'))->register($registry,'Records',layout:new ViewLayout('panel'));
$w=new Workspace($registry,$db);$ctx=new Context(new Identity('1','One'),'ui',$w->acl,$db);
$q=$db->prepare("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','records',?,'ui','allow','own','','')");foreach(['list','get','update'] as $action)$q->execute([$action]);
$read=fn($values)=>$w->executor->execute($ctx,'records','list',null,$values);
function verify(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
$first=$read(['mode'=>'dynamic','limit'=>100]);verify(count($first['items'])===100&&$first['previous']===null&&$first['next']!==null,'Bounded first load');
$second=$read(['mode'=>'dynamic','limit'=>100,'cursor'=>$first['next']]);verify((int)$second['items'][0]['id']<(int)$first['items'][99]['id'],'Forward keyset order');
$back=$read(['mode'=>'dynamic','limit'=>100,'cursor'=>$second['previous']]);verify(array_column($back['items'],'id')===array_column($first['items'],'id'),'Bidirectional cursor');
$seen=[];$page=$first;do{foreach($page['items'] as $row){verify(!isset($seen[$row['id']]),'No duplicate records');$seen[$row['id']]=true;}if(!$page['next'])break;$page=$read(['mode'=>'dynamic','limit'=>200,'cursor'=>$page['next']]);}while(true);verify(count($seen)===2500,'Every authorized row reachable');
$filtered=$read(['mode'=>'dynamic','filters'=>['title'=>'Record 4999']]);verify(count($filtered['items'])===1&&$filtered['items'][0]['id']==='4999','Server filter and scope');
verify($read(['mode'=>'dynamic','filters'=>['title'=>"' OR 1=1 --"]])['items']===[],'Bound filter');
try{$read(['mode'=>'dynamic','filters'=>['owner_id'=>'2']]);throw new RuntimeException('Undeclared filter accepted');}catch(Failure $e){verify($e->status===403,'Unknown filter rejected');}
$db->exec("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','records','list','ui','deny','id','4999','title')");
try{$read(['mode'=>'dynamic','filters'=>['title'=>'Record']]);throw new RuntimeException('Field denied filter accepted');}catch(Failure $e){verify($e->status===403,'Field filter prevents inference');}
$live=$w->observe($ctx,'records',['limit'=>100,'front'=>true]);$version=$live['version'];$count=$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn();
$again=$w->observe($ctx,'records',['limit'=>100,'front'=>true],$version);verify($again['version']===$version&&$count===$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn(),'Unchanged observations do not grow audit');
$db->exec("UPDATE records SET category='B' WHERE record_id=4999");$changed=$w->observe($ctx,'records',['limit'=>100,'front'=>true],$version);verify($changed['version']!==$version,'External writes observed');
$db->exec('DELETE FROM records WHERE record_id=4999');$deleted=$w->observe($ctx,'records',['limit'=>100,'front'=>true],$changed['version']);verify(!in_array('4999',array_column($deleted['items'],'id'),true),'Deletion observed');
// Batched polling (`__watch` with `subscriptions`): every entry answered on its own, a failing one never fails the others.
$batch=$w->watch($ctx,[['id'=>'a','resource'=>'records','query'=>['limit'=>100,'front'=>true]],['id'=>7,'resource'=>'missing','query'=>[]],['id'=>'c','resource'=>'records','query'=>['limit'=>100,'front'=>true],'version'=>$deleted['version']]]);
verify(array_column($batch,'id')===['a','7','c']&&$batch[0]['ok']&&count($batch[0]['data']['items'])===100&&$batch[0]['data']['version']===$deleted['version'],'Batched watch answers each subscription');
verify(!$batch[1]['ok']&&$batch[1]['status']===404&&$batch[2]['ok']&&($batch[2]['data']['unchanged']??false),'An unknown list is refused alone; an unchanged one answers its version only');
try{$w->watch($ctx,array_fill(0,Workspace::WATCH_LIMIT+1,['id'=>'x','resource'=>'records','query'=>[]]));verify(false,'Batch limit');}catch(Failure $e){verify($e->status===413,'Batch limit');}
try{$w->watch($ctx,[['id'=>['x'],'resource'=>'records']]);verify(false,'Malformed batch entry');}catch(Failure $e){verify($e->status===400,'Malformed batch entry');}
// A record watch (`{record: id}`, live.watch): the ordinary `get` answer, authorized again on every read, no list view needed.
$status=function(callable $read):int{try{$read();return 200;}catch(Failure $e){return $e->status;}};
$plain=$w->executor->execute($ctx,'records','get','1',[]);$count=(int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn();
$record=$w->observe($ctx,'records',['record'=>'1']);
verify($record['items']===[$plain]&&$record['previous']===null&&$record['next']===null&&is_string($record['version']),'A record watch answers the ordinary get');
verify((int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn()===$count+1&&$db->query("SELECT action||'/'||object_id FROM blade_audit ORDER BY id DESC LIMIT 1")->fetchColumn()==='subscribe/1','A record watch journals one subscribe with its id');
$same=$w->observe($ctx,'records',['record'=>'1'],$record['version']);
verify($same===['version'=>$record['version'],'unchanged'=>true]&&(int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn()===$count+1,'An unchanged record answers its version only, without audit');
$db->exec("UPDATE records SET title='Watched 1' WHERE record_id=1");$edited=$w->observe($ctx,'records',['record'=>'1'],$record['version']);
verify($edited['version']!==$record['version']&&$edited['items'][0]['title']==='Watched 1','A changed record is observed');
// A refusal is journaled once per attempt, like a refused `get` (the channel ends that subscription).
$last=fn()=>$db->query("SELECT resource||'/'||action||'/'||object_id||'/'||outcome FROM blade_audit ORDER BY id DESC LIMIT 1")->fetchColumn();
verify($status(fn()=>$w->observe($ctx,'records',['record'=>'2']))===403&&$last()==='records/subscribe/2/rejected','Another owner\'s record is refused (403) and journaled');
verify($status(fn()=>$w->observe($ctx,'records',['record'=>'999999']))===404&&$last()==='records/subscribe/999999/rejected','A missing record is refused (404) and journaled');
verify($status(fn()=>$w->observe($ctx,'missing',['record'=>'1']))===404&&$last()==='missing/subscribe/1/rejected','A missing resource is refused (404) and journaled');
$registry->add(new Blade\Feature\Action('pings','ping','Ping',[],fn()=>['ok'=>true]));
verify($status(fn()=>$w->observe($ctx,'pings',['record'=>'1']))===404,'A resource without a get action is refused (404)');
// `audit_action` stays out of the answer, as in the ordinary get; a developer error (5xx, retried by the channel) is not journaled.
$registry->add(new Blade\Feature\Action('previews','get','Előnézet',[],fn($c,$t)=>['id'=>$t['id'],'audit_action'=>'get_preview'],resolve:fn($c,$id)=>['id'=>$id,'owner'=>null]));
$registry->add(new Blade\Feature\Action('broken','get','Hibás',[],fn()=>'x',resolve:fn($c,$id)=>['id'=>$id,'owner'=>null]));
$db->exec("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','previews','get','ui','allow','all','',''),('user','1','broken','get','ui','allow','all','','')");
verify($w->observe($ctx,'previews',['record'=>'5'])['items']===[$w->executor->execute($ctx,'previews','get','5',[])],'audit_action never reaches the record watch');
$count=(int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn();
try{$w->observe($ctx,'broken',['record'=>'1']);verify(false,'A non-record get answer accepted');}catch(LogicException){}
verify((int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn()===$count,'A developer error of a record watch is not journaled');
verify($status(fn()=>$w->observe(new Context(new Identity('1','One'),'api',$w->acl,$db,['records.get']),'records',['record'=>'1']))===403,'A record watch is ui only');
$count=(int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn();
foreach([['record'=>'1','limit'=>1],['record'=>1],['record'=>''],['record'=>null]] as $bad)verify($status(fn()=>$w->observe($ctx,'records',$bad))===400,'Malformed record query refused');
verify((int)$db->query('SELECT COUNT(*) FROM blade_audit')->fetchColumn()===$count+4&&$last()==='records/subscribe//rejected','Malformed record queries are journaled');
$db->exec("DELETE FROM blade_rules WHERE subject_id='1' AND resource='records' AND action='get'");
verify($status(fn()=>$w->observe($ctx,'records',['record'=>'1'],$edited['version']))===403,'A revoked get ends a running record watch');
$q->execute(['get']);
$batch=$w->watch($ctx,[['id'=>'r','resource'=>'records','query'=>['record'=>'1']],['id'=>'d','resource'=>'records','query'=>['record'=>'2']]]);
verify($batch[0]['ok']&&$batch[0]['data']['items'][0]['id']==='1'&&!$batch[1]['ok']&&$batch[1]['status']===403,'Batched record watches are answered one by one');
// Every observation reads again: a value derived at read time (a heartbeat) changes the version without any write.
$beats=0;$registry->add(new Blade\Feature\Action('heartbeat','get','Állapot',[],function()use(&$beats){return ['id'=>'self','beat'=>++$beats];},resolve:fn($c,$id)=>['id'=>'self','owner'=>null]));
$db->exec("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','heartbeat','get','ui','allow','all','','')");
$beat=$w->observe($ctx,'heartbeat',['record'=>'self']);$next=$w->observe($ctx,'heartbeat',['record'=>'self'],$beat['version']);
verify($beat['items'][0]['beat']===1&&$next['items'][0]['beat']===2&&$next['version']!==$beat['version'],'A record is read again on every observation');
// A singleton list view watches its `self` record the same way (a list query is ignored).
$registry->view('heartbeat','Állapot',[['id'=>'beat','header'=>'Ütés']],['get'],singleton:true,id:'heartbeat');
verify($w->observe($ctx,'heartbeat',['limit'=>100])['items'][0]['beat']===3,'A singleton list watches its self record');
$db->exec("DELETE FROM blade_rules WHERE resource='heartbeat'");
verify($status(fn()=>$w->observe($ctx,'heartbeat',[]))===403&&$status(fn()=>$w->observe($ctx,'heartbeat',['record'=>'self']))===403,'A refused get refuses the singleton and the record watch');
// The object ACL is the ordinary get's: a resolver's `acl_id` (a calendar space, a file mount) decides, not the record id.
$registry->add(new Blade\Feature\Action('events','get','Esemény',[],fn($c,$t)=>['id'=>$t['id']],resolve:fn($c,$id)=>['id'=>$id,'acl_id'=>'space-a','owner'=>null]));
$db->exec("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','events','get','ui','allow','id','7','')");
verify($status(fn()=>$w->observe($ctx,'events',['record'=>'7']))===403&&$status(fn()=>$w->executor->execute($ctx,'events','get','7',[]))===403,'A record id alone grants no record watch');
$db->exec("UPDATE blade_rules SET object_id='space-a' WHERE resource='events'");
verify($w->observe($ctx,'events',['record'=>'7'])['items']===[['id'=>'7']],'The acl_id decides the record watch, as in the ordinary get');
try{new ViewLayout('panel',['cols'=>[['id'=>'grid']]]);throw new RuntimeException('Missing form accepted');}catch(InvalidArgumentException){}
$views=$w->views($ctx->actor);verify($views[0]['options']['layout']['formMode']==='panel','Layout reaches consumer');

// Media columns, MIME-class filter and declared search: an independent synthetic consumer over a real file space.
$tmp=(getenv('BLADE_TMP_DIR')?:dirname(__DIR__,2).'/tmp').'/lists-media-'.bin2hex(random_bytes(4));mkdir($tmp,0700,true);
$remove=function(string $path) use (&$remove):void{if(is_dir($path)&&!is_link($path)){foreach(scandir($path) as $name)if($name!=='.'&&$name!=='..')$remove($path.'/'.$name);rmdir($path);}elseif(file_exists($path)||is_link($path))unlink($path);};
try{
$mdb=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);Blade\Access\Schema::install($mdb);
$files=new Blade\Files\FileManagerDefinition('library','Library','media',['a'=>'Drive A','b'=>'Drive B'],allowedExtensions:['png','webm','txt'],contentRoot:$tmp.'/store');$files->install($mdb);
// FileManagerDefinition::register() registers its space as the media source of its resource.
$auto=new Registry();$files->register(new Workspace($auto,$mdb));verify($auto->mediaSource('library') instanceof Blade\Files\FileMedia,'File manager registers its media source');
// Here the actions are registered directly, so the test can count describe() calls through a wrapper.
$mreg=new Registry();$mw=new Workspace($mreg,$mdb);$storage=$files->storage($mdb,$mw->tasks);(new Blade\Files\FileActions($files,$storage))->register($mreg);
$describes=0;$inner=new Blade\Files\FileMedia($files,$storage);
$mreg->media('library',new class($inner,$describes) implements Blade\Feature\MediaSource{public function __construct(private Blade\Feature\MediaSource $inner,private int &$calls){}public function describe(Context $ctx,array $ids):array{$this->calls++;return $this->inner->describe($ctx,$ids);}public function classes():array{return $this->inner->classes();}public function classPredicate(Context $ctx,string $column,string $class):array{return $this->inner->classPredicate($ctx,$column,$class);}});
try{$mreg->media('library',$inner);throw new RuntimeException('Duplicate media source accepted');}catch(InvalidArgumentException){}
$gd=imagecreatetruecolor(120,80);imagefilledrectangle($gd,0,0,59,79,imagecolorallocate($gd,200,40,40));imagepng($gd,$tmp.'/pic.png');
Blade\Files\MediaProbe::process(['/usr/bin/ffmpeg','-nostdin','-v','error','-y','-f','lavfi','-i','testsrc=size=160x90:rate=25:duration=1','-c:v','libvpx','-b:v','200k',$tmp.'/clip.webm'],60);
verify(is_file($tmp.'/clip.webm')&&filesize($tmp.'/clip.webm')>0,'ffmpeg test video generated');file_put_contents($tmp.'/note.txt',"text\n");
$rootA=$storage->entry((int)$storage->root('a')['id']);$rootB=$storage->entry((int)$storage->root('b')['id']);
$png=(string)$storage->createFile($rootA,'pic.png','image/png',$tmp.'/pic.png');$webm=(string)$storage->createFile($rootA,'clip.webm','video/webm',$tmp.'/clip.webm');
$hidden=(string)$storage->createFile($rootB,'hidden-b.png','image/png',$tmp.'/pic.png');$text=(string)$storage->createFile($rootA,'note.txt','text/plain',$tmp.'/note.txt');
$mdb->exec('CREATE TABLE assets (id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id TEXT,title TEXT,note TEXT,file_id TEXT)');
$values=[$png,$webm,$hidden,$text,'','abc','999999',$png,$webm];$insert=$mdb->prepare('INSERT INTO assets(owner_id,title,note,file_id) VALUES (?,?,?,?)');
for($i=1;$i<=45;$i++)$insert->execute(['1',($i%5===0?'Banner 50%':'Asset ').$i,$i===7?'needle in a note':'plain',$values[$i%count($values)]]);
foreach([fn()=>new SqlResource('bad','assets','id',[new Field('title','Title',secret:true)],search:['title']),fn()=>new SqlResource('bad','assets','id',[new Field('title','Title')],search:['missing']),fn()=>new SqlResource('bad','assets','id',[new Field('title','Title','select',options:['a'=>'A'])],search:['title']),fn()=>new SqlResource('bad','assets','id',[new Field('title','Title',column:['media'=>'library'])],search:['title']),fn()=>new SqlResource('bad','assets','id',[new Field('title','Title')],search:['title','title'])] as $invalid){try{$invalid()->register(new Registry(),'Bad');throw new RuntimeException('Invalid search declaration accepted');}catch(InvalidArgumentException){}}
(new SqlResource('assets','assets','id',[new Field('title','Title'),new Field('note','Note'),new Field('file_id','File',column:['media'=>'library'])],'owner_id',search:['title','note']))->register($mreg,'Assets',tiles:true,rowHeight:56);
$rule=$mdb->prepare("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user',?,?,?,?,?,?,?,?)");
foreach(['1','2','3','4'] as $actor)foreach(['list','get'] as $action)$rule->execute([$actor,'assets',$action,'ui','allow','all','','']);
$rule->execute(['1','library','thumbnail_get','ui','allow','all','','']);$rule->execute(['2','library','thumbnail_get','ui','allow','id','a','']);$rule->execute(['3','library','thumbnail_get','ui','allow','all','','']);
$rule->execute(['3','assets','list','ui','deny','all','','note']);$rule->execute(['3','assets','list','ui','deny','all','','file_id']);
$rule->execute(['1','assets','list','api','allow','all','','']);$rule->execute(['1','library','thumbnail_get','api','allow','all','','']);
$as=fn(string $actor,string $channel='ui',array $scopes=[])=>new Context(new Identity($actor,'Actor '.$actor),$channel,$mw->acl,$mdb,$scopes);
$mread=fn(array $values,string $actor='1',?Context $c=null)=>$mw->executor->execute($c??$as($actor),'assets','list',null,$values);
$byFile=static function(array $page):array{$out=[];foreach($page['items'] as $item)$out[$item['file_id']??'-']=array_key_exists('file_id',$item['_media']??[])?$item['_media']['file_id']:'absent';return $out;};
$describes=0;$page=$mread(['limit'=>45]);$media=$byFile($page);
verify($describes===1,'One describe() call per window');
verify($media[$png]===['id'=>$png,'name'=>'pic.png','mime_type'=>'image/png','revision'=>'1','duration_ms'=>null,'width'=>120,'height'=>80,'thumbnail'=>'pending'],'Image descriptor before the thumbnail task');
verify($media[$webm]['mime_type']==='video/webm'&&abs($media[$webm]['duration_ms']-1000)<=100&&$media[$webm]['width']===160&&$media[$webm]['height']===90,'Video descriptor carries type, duration and size');
verify($media[$text]['thumbnail']==='none'&&$media[$hidden]['name']==='hidden-b.png','Non-thumbnailable file and permitted second mount');
verify($media['']===null&&$media['abc']===null&&$media['999999']===null,'Empty, invalid and unknown ids give null');
$mw->tasks->run(100,120);
$media=$byFile($mread(['limit'=>45]));verify($media[$png]['thumbnail']==='ready'&&$media[$webm]['thumbnail']==='ready','Thumbnail state after the background task');
$limited=$mread(['limit'=>45],'2');$media=$byFile($limited);
verify($media[$hidden]===null&&$media[$png]['name']==='pic.png'&&!str_contains(json_encode($limited),'hidden-b'),'Per-mount thumbnail ACL: no descriptor and no name for the other mount');
$none=$mread(['limit'=>45],'4');verify(array_unique(array_values($byFile($none)))===[null]&&!str_contains(json_encode($none),'pic.png')&&!str_contains(json_encode($none),'image/png'),'No thumbnail_get right: every descriptor null, nothing leaked');
verify(array_unique(array_values($byFile($mread(['limit'=>45],'3'))))===['absent'],'Denied media field has no _media entry');
verify(array_unique(array_values($byFile($mread(['limit'=>45],'1',$as('1','api',['assets.list'])))))===[null],'API token without the thumbnail scope gets null');
verify($byFile($mread(['limit'=>45],'1',$as('1','api',['assets.list','library.thumbnail_get'])))[$png]['name']==='pic.png','API token with the thumbnail scope');
$one=$mw->executor->execute($as('1'),'assets','get','1',[]);verify($one['_media']['file_id']['id']===$webm,'Get projection carries the media descriptor');
$plain=$mw->executor->execute($as('1'),'assets','list',null,[]);$byId=array_column($plain['items'],null,'id');verify(isset($plain['matched'])&&array_key_exists('next',$plain)&&$byId['1']['_media']['file_id']['id']===$webm&&$byId['5']['_media']['file_id']===null,'A list without parameters is the first cursor window, with media descriptors');
// MIME-class filter on the media column.
$definitions=array_column($mreg->get('assets','list')->listSource->filterDefinitions($as('1')),null,'name');
verify($definitions['file_id']['type']==='select'&&$definitions['file_id']['options']===['image'=>'Kép','video'=>'Videó'],'Media column advertised as a class select');
verify(!isset(array_column($mreg->get('assets','list')->listSource->filterDefinitions($as('3')),null,'name')['file_id']),'Denied media field not advertised');
$images=$mread(['limit'=>100,'filters'=>['file_id'=>'image']]);$classes=array_values(array_unique(array_column($images['items'],'file_id')));sort($classes);$both=[$png,$hidden];sort($both);verify($classes===$both,'Image class filter');
// The class filter follows the same per-mount rule as the descriptors: no type of a hidden file is revealed.
$limitedImages=$mread(['limit'=>100,'filters'=>['file_id'=>'image']],'2');verify(array_values(array_unique(array_column($limitedImages['items'],'file_id')))===[$png],'Class filter limited to readable mounts');
$expected=count(array_filter(range(1,45),fn($i)=>in_array($values[$i%count($values)],[$png,$hidden],true)));verify($images['matched']===$expected&&count($images['items'])===$expected&&$images['total']===45,'Class filter counts');
$videos=$mread(['limit'=>100,'filters'=>['file_id'=>'video','title'=>'Asset']]);verify($videos['items']&&array_values(array_unique(array_column($videos['items'],'file_id')))===[$webm]&&!array_filter($videos['items'],fn($r)=>!str_starts_with($r['title'],'Asset')),'Video class filter combined with a text filter');
try{$mread(['filters'=>['file_id'=>'audio']]);throw new RuntimeException('Unknown media class accepted');}catch(Failure $e){verify($e->status===400,'Unknown media class rejected with 400');}
try{$mread(['filters'=>['file_id'=>$png]]);throw new RuntimeException('Raw id filter accepted');}catch(Failure $e){verify($e->status===400,'Media filter takes classes, not ids');}
try{$mread(['filters'=>['file_id'=>'image']],'3');throw new RuntimeException('Denied media filter accepted');}catch(Failure $e){verify($e->status===403,'Denied media field filter 403');}
// Declared search: combined with filter, sort and cursor paging; field ACL decides which fields are searched.
$meta=fn(string $actor)=>$mreg->get('assets','list')->listSource->searchMetadata($as($actor));
verify($meta('1')===['fields'=>['title','note']]&&$meta('3')===['fields'=>['title']],'Search metadata lists only queryable fields');
$sorted=['field'=>'title','direction'=>'asc'];$query=['limit'=>1,'search'=>'  Asset 1 ','sort'=>$sorted,'filters'=>['file_id'=>'image']];
$want=array_values(array_filter(range(1,45),fn($i)=>$i%5!==0&&str_contains('Asset '.$i,'Asset 1')&&in_array($values[$i%count($values)],[$png,$hidden],true)));
$titles=[];$page=$mread($query);$pages=0;
do{verify($page['matched']===count($want),'Search matched count includes the search');foreach($page['items'] as $row){verify(!isset($titles[$row['id']]),'No duplicate search rows');$titles[$row['id']]=$row['title'];}if(!$page['next'])break;$page=$mread([...$query,'cursor'=>$page['next']]);$pages++;}while(true);
$check=array_values($titles);$copy=$check;sort($copy,SORT_STRING);
verify(count($titles)===count($want)&&count($want)>=3&&$pages===count($want)-1&&$check===$copy,'Search pages cover every match once, in sort order');
$back=$mread([...$query,'cursor'=>$page['previous']]);verify(count($back['items'])===1&&$back['items'][0]['title']===$check[count($check)-2]&&!array_diff(array_column($back['items'],'id'),array_keys($titles)),'Search with a reverse cursor');
$percent=$mread(['limit'=>100,'search'=>'50%']);verify(count($percent['items'])===9&&$percent['matched']===9,'Search escapes LIKE wildcards');
verify(count($mread(['limit'=>100,'search'=>'needle'])['items'])===1&&$mread(['limit'=>100,'search'=>'needle'],'3')['items']===[],'Non-queryable fields are excluded from search');
$rule->execute(['4','assets','list','ui','deny','all','','title']);$rule->execute(['4','assets','list','ui','deny','all','','note']);
verify($meta('4')===null&&$mread(['limit'=>100,'search'=>'Asset'],'4')['items']===[]&&$mread(['limit'=>100,'search'=>'Asset'],'4')['matched']===0,'No searchable field: no search metadata, no match');
verify($mread(['limit'=>100,'search'=>'   '])['matched']===45,'Blank search is no search');
foreach([str_repeat('x',101),"a\0b",["Asset"],"\xff",5] as $bad){try{$mread(['search'=>$bad]);throw new RuntimeException('Invalid search accepted');}catch(Failure $e){verify($e->status===400,'Invalid search rejected');}}
verify(count($mread(['limit'=>100,'search'=>str_repeat('é',100)])['items'])===0,'100 multibyte characters accepted');
$live=$mw->observe($as('1'),'assets',['limit'=>50,'front'=>true,'search'=>'Asset 1']);verify(count($live['items'])===$mread(['limit'=>100,'search'=>'Asset 1'])['matched']&&isset($live['items'][0]['_media']),'Live window honours search and media');
}finally{$remove($tmp);}
verify(!file_exists($tmp),'Media scratch removed');
// Delete policy `archive` and computed read-only columns (U5): an independent synthetic consumer.
$adb=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);Blade\Access\Schema::install($adb);
$adb->exec("CREATE TABLE docs(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,code TEXT NOT NULL DEFAULT '',archived_at TEXT NULL,archived_by TEXT NOT NULL DEFAULT '')");
$adb->exec('CREATE TABLE refs(id INTEGER PRIMARY KEY AUTOINCREMENT,doc_id TEXT NOT NULL)');
$insert=$adb->prepare('INSERT INTO docs(title,code) VALUES (?,?)');for($i=1;$i<=10;$i++)$insert->execute([sprintf('Doc %02d',$i),sprintf('C%02d',$i)]);
$adb->exec("INSERT INTO refs(doc_id) VALUES ('3'),('3'),('3'),('5')");
$saved=$deletedHook=[];
$computedField=new Field('refs','References','number');
$docsDefinition=fn(array $computed,array $fields=[])=>new SqlResource('docs','docs','id',$fields?:[new Field('title','Title',required:true),new Field('code','Code',validation:['unique'=>true]),$computedField],computed:$computed,unique:[['title']]);
foreach([['missing'=>'1'],['title'=>'1'],['refs'=>'SELECT 1; DROP TABLE docs'],['refs'=>'SELECT ?'],['refs'=>'']] as $invalid){try{$docsDefinition($invalid);throw new RuntimeException('Invalid computed column accepted');}catch(InvalidArgumentException){}}
foreach([new Field('refs','R','textarea'),new Field('refs','R',column:['editable'=>true]),new Field('refs','R','multiselect',options:['1'=>'1'])] as $bad){try{$docsDefinition(['refs'=>'1'],[new Field('title','Title'),$bad]);throw new RuntimeException('Invalid computed field accepted');}catch(InvalidArgumentException){}}
$docs=new SqlResource('docs','docs','id',[new Field('title','Title',required:true),new Field('code','Code',validation:['unique'=>true]),$computedField],
    afterSave:function(Context $c,string $id) use (&$saved){$saved[]=$id;return null;},afterDelete:function(Context $c,string $id,array $target) use (&$deletedHook){$deletedHook[]=[$id,$target['row']['title']];},
    unique:[['title']],computed:['refs'=>'SELECT COUNT(*) FROM refs WHERE refs.doc_id = CAST(blade_base.id AS TEXT)']);
$areg=new Registry();$docs->register($areg,'Docs');
try{$docs->registerDelete($areg,'purge');throw new RuntimeException('Invalid delete policy accepted');}catch(InvalidArgumentException){}
$docs->registerDelete($areg,'archive');
$aw=new Workspace($areg,$adb);$actx=new Context(new Identity('1','One'),'ui',$aw->acl,$adb);
$q=$adb->prepare("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','docs',?,'ui','allow','all','','')");foreach(['list','get','create','update','delete'] as $action)$q->execute([$action]);
$acall=fn(string $action,?string $id,array $values=[])=>$aw->executor->execute($actx,'docs',$action,$id,$values);
$aview=$aw->views($actx->actor)[0];$aactions=array_column($aview['actions'],null,'name');
verify(in_array('refs',$aview['options']['sortable'],true)&&!in_array('refs',array_column($aactions['create']['fields'],'name'),true)&&!in_array('refs',array_column($aactions['update']['fields'],'name'),true),'Computed column sortable, never a form field');
verify(str_contains($aactions['delete']['confirm']['message'],'archiválódik')&&!isset($aactions['delete']['usages']),'Archive confirmation; no usages flag without providers');
$bySort=$acall('list',null,['limit'=>3,'sort'=>['field'=>'refs','direction'=>'desc']]);
verify(array_column($bySort['items'],'id')===['3','5','10']&&(int)$bySort['items'][0]['refs']===3,'Computed column listed and sorted on the server');
verify($acall('list',null,['limit'=>10,'filters'=>['refs'=>'1']])['matched']===1&&(int)$acall('get','3')['refs']===3,'Computed column filterable and read by get');
// A computed select (FB-0212): a state derived from another table, labelled by its options, filtered and toned like a stored one.
$stateReg=new Registry();(new SqlResource('doc_states','docs','id',[new Field('title','Title'),new Field('used','Used','select',options:['yes'=>'Referenced','no'=>'Unreferenced'],column:['tones'=>['yes'=>'warning']])],
    computed:['used'=>"CASE WHEN (SELECT COUNT(*) FROM refs WHERE refs.doc_id = CAST(blade_base.id AS TEXT)) > 0 THEN 'yes' ELSE 'no' END"]))->register($stateReg,'States',create:false,update:false);
$sw=new Workspace($stateReg,$adb);$sctx=new Context(new Identity('1','One'),'ui',$sw->acl,$adb);
foreach(['list','get'] as $action)$adb->prepare("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','doc_states',?,'ui','allow','all','','')")->execute([$action]);
$sview=$sw->views($sctx->actor)[0];$scolumn=array_column($sview['options']['columns'],null,'id')['used'];$sfilter=array_column($sview['options']['filters'],null,'name')['used']??null;
verify($scolumn['options']===['yes'=>'Referenced','no'=>'Unreferenced']&&json_encode($scolumn['tones'])==='{"yes":"warning"}'&&($sfilter['type']??null)==='select'&&json_encode(array_column($sview['options']['detailFields'],null,'id')['used']['tones'])==='{"yes":"warning"}','Computed select column with options, tones and a select filter');
verify($sw->executor->execute($sctx,'doc_states','list',null,['limit'=>10,'filters'=>['used'=>'yes']])['matched']===2&&$sw->executor->execute($sctx,'doc_states','get','5',[])['used']==='yes','Computed select filtered by its option and read by get');
$revision=$acall('get','5')['revision'];$adb->exec("INSERT INTO refs(doc_id) VALUES ('5')");
verify($acall('get','5')['revision']===$revision&&(int)$acall('get','5')['refs']===2,'A changed computed value does not make the revision stale');
try{$acall('update','5',['refs'=>'9','revision'=>$revision]);throw new RuntimeException('Computed column written');}catch(Failure $e){verify($e->status===400,'Computed column never writable');}
$acall('update','5',['title'=>'Doc 05 edited','revision'=>$revision]);verify($saved===['5'],'after_save runs on update');
// Archive: the row is marked and every framework read hides it; the hook is after_delete, never after_save.
$acall('delete','3',['revision'=>$acall('get','3')['revision']]);
$archivedRow=$adb->query('SELECT archived_at, archived_by FROM docs WHERE id=3')->fetch(PDO::FETCH_ASSOC);
verify($archivedRow['archived_at']!==null&&$archivedRow['archived_by']==='1'&&$deletedHook===[['3','Doc 03']]&&$saved===['5'],'Archived with actor; after_delete called, after_save not');
try{$acall('get','3');throw new RuntimeException('Archived row read');}catch(Failure $e){verify($e->status===404,'Archived row hidden from target()');}
try{$acall('delete','3',['revision'=>'x']);throw new RuntimeException('Archived row deleted again');}catch(Failure $e){verify($e->status===404,'Archived row cannot be deleted again');}
$all=$acall('list',null,['limit'=>4,'sort'=>['field'=>'id','direction'=>'asc']]);
verify($all['total']===9&&$all['matched']===9&&!in_array('3',array_column($all['items'],'id'),true),'Archived row hidden from list and counts');
$next=$acall('list',null,['limit'=>4,'sort'=>['field'=>'id','direction'=>'asc'],'cursor'=>$all['next']]);
verify($next['items'][0]['_number']===5&&$next['items'][0]['id']==='6','Rank counts live rows only');
verify($acall('list',null,['limit'=>10,'filters'=>['title'=>'Doc 03']])['matched']===0&&$acall('list',null,['limit'=>10,'search'=>'Doc 03'])['matched']===0,'Archived row hidden from filters');
verify(!in_array('3',array_column($aw->observe($actx,'docs',['limit'=>50,'front'=>true])['items'],'id'),true),'Archived row hidden from live windows');
verify($acall('list',null,['limit'=>10,'sort'=>['field'=>'refs','direction'=>'desc']])['items'][0]['id']==='5','Archived row hidden from computed sorting');
$recreated=$acall('create',null,['title'=>'Doc 03','code'=>'C03']);
verify($recreated['id']!=='3'&&(int)$adb->query("SELECT COUNT(*) FROM docs WHERE code='C03'")->fetchColumn()===2,'Unique checks ignore archived rows');
try{$acall('create',null,['title'=>'Doc 03','code'=>'C99']);throw new RuntimeException('Live duplicate accepted');}catch(Failure $e){verify($e->status===409,'Unique checks still see live rows');}
// PHP Lookup over an archive-policy table hides archived rows on request (JSON lookups get the same predicate at compile time).
verify(!isset((new Blade\Feature\Lookup('docs','docs','id','title',hideArchived:true))->options($actx)['3'])&&isset((new Blade\Feature\Lookup('docs','docs','id','title'))->options($actx)['3']),'Lookup hides archived rows with hideArchived');
// The preview of a delete is journaled as `delete_preview` (ACL on `delete`), never as a successful `delete`.
$adb->exec('DELETE FROM blade_audit');
$preview=$acall('delete','6',['revision'=>$acall('get','6')['revision'],'preview'=>'1']);
verify($preview===['count'=>1,'usages'=>[]]&&$adb->query("SELECT action||':'||outcome FROM blade_audit WHERE resource='docs' AND object_id='6' ORDER BY id")->fetchAll(PDO::FETCH_COLUMN)===['get:success','delete_preview:success'],'Delete preview journaled as delete_preview');
$adb->exec("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','docs','delete','ui','deny','all','','')");
try{$acall('delete','6',['revision'=>'x','preview'=>'1']);throw new RuntimeException('Denied preview accepted');}catch(Failure $e){verify($e->status===403,'Preview needs the delete right');}
// Policy `archive` without the consumer columns: the first archive-aware read fails with a logged developer error.
$adb->exec('CREATE TABLE plain(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL)');$adb->exec("INSERT INTO plain(title) VALUES ('x')");
$plain=new SqlResource('plain','plain','id',[new Field('title','Title')]);$plain->register($areg,'Plain');$plain->registerDelete($areg,'archive');
$plainRule=$adb->prepare("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','plain',?,'ui','allow','all','','')");foreach(['list','get','delete'] as $action)$plainRule->execute([$action]);
$log=tempnam(sys_get_temp_dir(),'blade-log');$previousLog=ini_set('error_log',$log);
try{
    foreach([['list',null,['limit'=>5]],['get','1',[]],['delete','1',['revision'=>'x']]] as [$action,$id,$values]){
        try{$aw->executor->execute($actx,'plain',$action,$id,$values);throw new RuntimeException('Archive policy without columns accepted');}catch(Failure $e){verify($e->status===500,'Missing archive columns fail '.$action);}
    }
    verify(substr_count((string)file_get_contents($log),"Delete policy 'archive' of plain needs the columns archived_at (NULL) and archived_by on plain.")===3,'Developer error names the missing columns');
}finally{ini_set('error_log',(string)$previousLog);@unlink($log);}
// Several views of one resource (docs/toolkit.md#views): each list view reads the resource's own `list`; a project
// view of the same resource does not change what is observed; `registerDelete()` reaches every list view of it.
$vreg=new Registry();$vsrc=new SqlResource('records','records','record_id',[new Field('title','Title'),new Field('category','Category','select',options:['A'=>'A','B'=>'B'])],'owner_id');
$vsrc->register($vreg,'Records');$vreg->view('records','Category B',[['id'=>'title','header'=>'Title']],['get'],id:'records.b',rowNumbers:false);
$vreg->addView(new Blade\Feature\View('demo.chart','demo.chart','Chart','records',actions:['list'],options:['series'=>'category']));
$vsrc->registerDelete($vreg);
verify($vreg->viewById('records')->actions===['get','create','update','delete']&&$vreg->viewById('records.b')->actions===['get','delete']&&$vreg->viewById('demo.chart')->actions===['list'],'registerDelete() appends to every list view of the resource');
$vw=new Workspace($vreg,$db);$vviews=array_column($vw->views($ctx->actor),null,'id');
verify(array_keys($vviews)===['records','records.b','demo.chart']&&$vviews['records.b']['resource']==='records'&&$vviews['records.b']['options']['rowNumbers']===false&&$vviews['records']['options']['rowNumbers']===true&&json_encode($vviews['records.b']['options']['filters'])===json_encode($vviews['records']['options']['filters']),'Two list views of one resource keep their own options and share its filters');
$vlive=$vw->observe($ctx,'records',['limit'=>10,'front'=>true]);verify(count($vlive['items'])===10,'A resource with list and project views stays observable');
// Manual order (SqlResource `order`): the position is server-owned (read-only, outside the revision), a new record goes
// last within its scope, the list sorts by the position only and `move` renumbers the scope; a list view's `drop`.
$odb=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);Blade\Access\Schema::install($odb);
$odb->exec('CREATE TABLE steps(id INTEGER PRIMARY KEY AUTOINCREMENT,list_id TEXT NOT NULL,title TEXT NOT NULL,position INTEGER NOT NULL DEFAULT 0)');
$stepFields=fn()=>[new Field('list_id','List'),new Field('title','Title'),new Field('position','Position','number')];
foreach([['field'=>'missing'],['field'=>'title'],['field'=>'position','scope'=>'missing'],['field'=>'position','scope'=>'position'],['field'=>'position','extra'=>1]] as $bad){try{new SqlResource('steps','steps','id',$stepFields(),order:$bad);throw new RuntimeException('Invalid manual order accepted');}catch(InvalidArgumentException){}}
$oreg=new Registry();$steps=(new SqlResource('steps','steps','id',$stepFields(),order:['field'=>'position','scope'=>'list_id']));
$steps->register($oreg,'Steps');
$oreg->updateView(Blade\Feature\View::list('steps','Steps',[['id'=>'title','header'=>'Title']],['get','create','update','move'],drop:['from'=>'records','field'=>'title']));
foreach([[['from'=>'records'],['get','create']],[['from'=>'Bad name','field'=>'title'],['get','create']],[['from'=>'records','field'=>'missing'],['get','create']],[['from'=>'records','field'=>'title'],['get']]] as $i=>[$bad,$actions]){try{$oreg->addView(Blade\Feature\View::list('steps','B',[],$actions,id:'steps.bad'.$i,drop:$bad));throw new RuntimeException('Invalid drop accepted');}catch(InvalidArgumentException){}}
$ow=new Workspace($oreg,$odb);$octx=new Context(new Identity('1','One'),'ui',$ow->acl,$odb);
$q=$odb->prepare("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','steps',?,'ui','allow','all','','')");foreach(['list','get','create','update','move'] as $action)$q->execute([$action]);
$ocall=fn(string $action,?string $id,array $values=[])=>$ow->executor->execute($octx,'steps',$action,$id,$values);
$stepView=array_column($ow->views($octx->actor),null,'id')['steps'];
verify($stepView['options']['order']===['field'=>'position','scope'=>'list_id']&&$stepView['options']['sortable']===['position']&&$stepView['options']['drop']===['from'=>'records','field'=>'title'],'Order and drop reach the view');
verify(!in_array('position',array_column(array_column($stepView['actions'],null,'name')['create']['fields'],'name'),true),'The position is not an input');
$ids=[];foreach(['a','b','c'] as $title)$ids[$title]=(string)$ocall('create',null,['list_id'=>'1','title'=>$title])['id'];
$other=(string)$ocall('create',null,['list_id'=>'2','title'=>'x'])['id'];
$order=fn()=>array_map(fn($row)=>$row['title'],$ocall('list',null,['filters'=>['list_id'=>'1']])['items']);
verify($order()===['a','b','c']&&(int)$ocall('get',$other)['position']===1,'New records go last within their scope');
try{$ocall('list',null,['sort'=>['field'=>'title','direction'=>'asc']]);throw new RuntimeException('Sorting a manual order by another field accepted');}catch(Failure $e){verify($e->status===403,'Only the position sorts');}
$revision=$ocall('get',$ids['b'])['revision'];
verify($ocall('move',$ids['c'],['before'=>$ids['a'],'revision'=>$ocall('get',$ids['c'])['revision']])['position']===1&&$order()===['c','a','b'],'Moved in front of another record');
verify($ocall('get',$ids['b'])['revision']===$revision,'Other records keep their revision');
$ocall('move',$ids['c'],['before'=>'','revision'=>$ocall('get',$ids['c'])['revision']]);verify($order()===['a','b','c'],'Moved last');
try{$ocall('move',$ids['a'],['before'=>$other,'revision'=>$ocall('get',$ids['a'])['revision']]);throw new RuntimeException('A record of another scope accepted as move target');}catch(Failure $e){verify(isset($e->fieldErrors['before']),'Foreign target is a field error');}
try{$ocall('move',$ids['a'],['before'=>'','revision'=>'stale']);throw new RuntimeException('Stale move accepted');}catch(Failure $e){verify($e->status===409,'Stale revision refused');}
// Time-range filters (Field::$timeRange, FB-0296): a half-open UTC interval beside text, equality and the scope, in
// every page of the cursor window and in a live observation; malformed or empty intervals and declaration-time use refused.
$tdb=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);Blade\Access\Schema::install($tdb);
$tdb->exec('CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT,folder TEXT,subject TEXT,unread INTEGER,received_at TEXT)');
$tinsert=$tdb->prepare('INSERT INTO messages(folder,subject,unread,received_at) VALUES (?,?,?,?)');
// Budapest's 25-hour 2026-10-25 runs from 2026-10-24 22:00:00Z to 2026-10-25 23:00:00Z.
foreach([['in','Report before',1,'2026-10-24 21:59:59'],['in','Report start',1,'2026-10-24 22:00:00'],['in','Report seen',0,'2026-10-25 10:00:00'],['in','Other start',1,'2026-10-24 22:00:00'],
    ['in','Report late',1,'2026-10-25 22:30:00'],['in','Report end',1,'2026-10-25 23:00:00'],['out','Report elsewhere',1,'2026-10-25 10:00:00']] as $row)$tinsert->execute($row);
for($i=0;$i<250;$i++)$tinsert->execute(['in','Report bulk '.$i,1,sprintf('2026-10-25 %02d:%02d:00',intdiv($i,60)%24,$i%60)]);
$tregistry=new Registry();
(new SqlResource('messages','messages','id',[new Field('folder','Folder'),new Field('subject','Subject'),new Field('unread','Unread','checkbox'),new Field('received_at','Received',timeRange:true)]))->register($tregistry,'Messages');
$tw=new Workspace($tregistry,$tdb);$tctx=new Context(new Identity('1','One'),'ui',$tw->acl,$tdb);
$tdb->exec("INSERT INTO blade_rules(subject_type,subject_id,resource,action,channel,effect,scope,object_id,field_name) VALUES ('user','1','messages','list','ui','allow','all','','')");
$tread=fn($values)=>$tw->executor->execute($tctx,'messages','list',null,$values);
$day='2026-10-24T22:00:00Z/2026-10-25T23:00:00Z';
$query=['filters'=>['subject'=>'Report','unread'=>'1','received_at'=>$day],'scope'=>['field'=>'folder','value'=>'in'],'sort'=>['field'=>'received_at','direction'=>'asc'],'limit'=>100];
$subjects=[];$page=$tread(['mode'=>'dynamic',...$query]);
while(true){foreach($page['items'] as $item)$subjects[]=$item['subject'];if(!$page['next'])break;$page=$tread(['mode'=>'dynamic',...$query,'cursor'=>$page['next']]);}
verify($page['matched']===252&&count($subjects)===252&&$subjects[0]==='Report start'&&end($subjects)==='Report late'&&!array_intersect($subjects,['Report before','Report end','Report seen','Other start','Report elsewhere']),'Time range: start included, end excluded, with text, equality and scope across pages');
verify(array_map(fn($f)=>$f['timeRange']??false,array_column($tregistry->get('messages','list')->listSource->filterDefinitions($tctx),null,'name'))['received_at']===true,'Time-range filter metadata');
$observed=$tw->observe($tctx,'messages',[...$query,'limit'=>600,'front'=>true]);verify($observed['matched']===252,'Live observation keeps the interval');
$tdb->exec("INSERT INTO messages(folder,subject,unread,received_at) VALUES ('in','Report arrived',1,'2026-10-25 22:59:59'),('in','Report next day',1,'2026-10-25 23:00:01')");
$again=$tw->observe($tctx,'messages',[...$query,'limit'=>600,'front'=>true],$observed['version']);verify($again['matched']===253&&in_array('Report arrived',array_column($again['items'],'subject'),true)&&!in_array('Report next day',array_column($again['items'],'subject'),true),'Live update within the interval');
verify($tread(['mode'=>'dynamic','filters'=>['received_at'=>'2026-10-25T22:29:59.001Z/2026-10-25T22:30:00.000Z']])['matched']===0&&$tread(['mode'=>'dynamic','filters'=>['received_at'=>'2026-10-25T22:29:59.001Z/2026-10-25T22:30:00.001Z']])['matched']===1,'A fraction rounds a bound up to the next second');
foreach(['2026-10-25','Report','2026-10-25T00:00:00Z','2026-10-25T00:00:00Z/2026-10-25T00:00:00Z','2026-10-26T00:00:00Z/2026-10-25T00:00:00Z','2026-02-30T00:00:00Z/2026-03-01T00:00:00Z','2026-10-25T00:00:00+01:00/2026-10-26T00:00:00Z','2026-10-25T00:00:00Z/2026-10-26T00:00:00Z/2026-10-27T00:00:00Z','2026-10-25 00:00:00/2026-10-26 00:00:00','2026-10-25T00:00:00Z/9999-12-31T23:59:59.500Z'] as $bad){
    try{$tread(['mode'=>'dynamic','filters'=>['received_at'=>$bad]]);throw new RuntimeException('Malformed interval accepted: '.$bad);}catch(Failure $e){verify($e->status===400,'Malformed interval refused: '.$bad);}
}
verify(Blade\Feature\Field::timeRange('0001-01-01T00:00:00Z/9999-12-31T23:59:59Z')===['0001-01-01 00:00:00','9999-12-31 23:59:59'],'The whole range of four-digit years');
verify(!Registry::filterable(new Field('received_at','Received',timeRange:true),'x'),'A time-range field is no fixed declaration filter');
foreach([fn()=>new Field('d','D','date',timeRange:true),fn()=>new Field('d','D',secret:true,timeRange:true),fn()=>new Field('d','D',max:18,timeRange:true),fn()=>new Field('d','D',scopeOnly:true,timeRange:true)] as $declare){
    try{$declare();throw new RuntimeException('An invalid time-range field accepted');}catch(InvalidArgumentException){}
}
$provider=new Blade\Feature\ListQuery([['field'=>'at','value'=>$day,'match'=>'range','from'=>'2026-10-24 22:00:00','to'=>'2026-10-25 23:00:00']],'',[],['field'=>'id','direction'=>'asc'],0,10,'id');
verify(array_column($provider->apply([['id'=>'1','at'=>'2026-10-24 21:59:59'],['id'=>'2','at'=>'2026-10-24 22:00:00'],['id'=>'3','at'=>'2026-10-25 22:59:59'],['id'=>'4','at'=>'2026-10-25 23:00:00'],['id'=>'5','at'=>null]]),'id')===['2','3'],'Provider rows: the same half-open interval');
echo "61ade dynamic list, scope, filters, external changes, layout, media, class filter, search, archive policy, computed column, manual order and time-range tests passed.\n";
