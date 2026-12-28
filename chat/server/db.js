import {DatabaseSync} from 'node:sqlite'
// Append only. Each entry runs once, in order, tracked by user_version.
const migrations=[`
create table users(id integer primary key,username text not null unique collate nocase,display text not null,password text not null,bio text not null default '',color integer not null default 0,created integer not null);
create table sessions(hash text primary key,user_id integer not null references users on delete cascade,created integer not null,seen integer not null,agent text not null default '');
create index sessions_user on sessions(user_id);
create table servers(id integer primary key,name text not null,owner_id integer not null references users);
create table members(server_id integer not null references servers on delete cascade,user_id integer not null references users on delete cascade,joined integer not null,primary key(server_id,user_id)) without rowid;
create index members_user on members(user_id);
create table roles(id integer primary key,server_id integer not null references servers on delete cascade,name text not null,color text not null default '',position integer not null,perms integer not null,everyone integer not null default 0);
create index roles_server on roles(server_id);
create table member_roles(role_id integer not null references roles on delete cascade,server_id integer not null,user_id integer not null,primary key(role_id,user_id),foreign key(server_id,user_id) references members on delete cascade) without rowid;
create index member_roles_member on member_roles(server_id,user_id);
create table channels(id integer primary key,server_id integer references servers on delete cascade,kind text not null check(kind in('text','voice','category','dm','group')),name text not null default '',topic text not null default '',parent_id integer references channels on delete set null,position integer not null default 0,last_message integer not null default 0);
create index channels_server on channels(server_id);
create table channel_overrides(channel_id integer not null references channels on delete cascade,role_id integer not null references roles on delete cascade,allow integer not null default 0,deny integer not null default 0,primary key(channel_id,role_id)) without rowid;
create table recipients(channel_id integer not null references channels on delete cascade,user_id integer not null references users on delete cascade,primary key(channel_id,user_id)) without rowid;
create index recipients_user on recipients(user_id);
create table messages(id integer primary key,channel_id integer not null references channels on delete cascade,author_id integer not null references users,content text not null,reply_to integer,edited integer,pinned integer not null default 0,nonce text);
create index messages_channel on messages(channel_id,id);
create table reactions(message_id integer not null references messages on delete cascade,emoji text not null,user_id integer not null references users on delete cascade,created integer not null,primary key(message_id,emoji,user_id)) without rowid;
create table reads(user_id integer not null references users on delete cascade,channel_id integer not null references channels on delete cascade,message_id integer not null,primary key(user_id,channel_id)) without rowid;
create table mentions(message_id integer not null references messages on delete cascade,user_id integer not null references users on delete cascade,channel_id integer not null,primary key(user_id,channel_id,message_id)) without rowid;
create index mentions_message on mentions(message_id);
create table invites(code text primary key,server_id integer not null references servers on delete cascade,creator_id integer not null references users,expires integer,max_uses integer,uses integer not null default 0);
create table bans(server_id integer not null references servers on delete cascade,user_id integer not null references users on delete cascade,reason text not null default '',primary key(server_id,user_id)) without rowid;
`,`
create table relations(user_id integer not null references users on delete cascade,other_id integer not null references users on delete cascade,kind text not null,primary key(user_id,other_id)) without rowid;
create table audit(id integer primary key,server_id integer not null references servers on delete cascade,user_id integer not null references users,action text not null,detail text not null,time integer not null);
create index audit_server on audit(server_id,id);
`,`
create table files(id text primary key,user_id integer not null references users on delete cascade,kind text not null,channel_id integer references channels on delete cascade,message_id integer references messages on delete cascade,name text not null,type text not null,size integer not null,width integer,height integer,position integer not null default 0,created integer not null);
create index files_message on files(message_id);create index files_user on files(user_id);create index files_channel on files(channel_id);
alter table users add column avatar text;alter table servers add column icon text;
create virtual table messages_fts using fts5(content,content='messages',content_rowid='id',tokenize='unicode61 remove_diacritics 2');
create trigger messages_fts_add after insert on messages begin insert into messages_fts(rowid,content) values(new.id,new.content);end;
create trigger messages_fts_remove after delete on messages begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);end;
create trigger messages_fts_edit after update of content on messages begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);insert into messages_fts(rowid,content) values(new.id,new.content);end;
insert into messages_fts(messages_fts) values('rebuild');
`,`
alter table channels add column thread_of integer;create unique index channels_thread on channels(thread_of) where thread_of is not null;create index channels_parent on channels(parent_id);
alter table users add column status text not null default 'online';alter table users add column note text not null default '';
create table emojis(id integer primary key,server_id integer not null references servers on delete cascade,name text not null,file_id text not null,unique(server_id,name));
`,`
create table notify(user_id integer not null references users on delete cascade,scope integer not null,level text not null,until integer,primary key(user_id,scope)) without rowid;create index notify_scope on notify(scope);
`,`
create table settings(key text primary key,value text not null) without rowid;
create table push(endpoint text primary key,user_id integer not null references users on delete cascade,session text not null references sessions(hash) on delete cascade,p256dh text not null,auth text not null,created integer not null);create index push_user on push(user_id);create index push_session on push(session);
`,`
create table timeouts(server_id integer not null references servers on delete cascade,user_id integer not null references users on delete cascade,until integer not null,primary key(server_id,user_id)) without rowid;
alter table channels add column slow integer not null default 0;
`,`
create table polls(message_id integer primary key references messages on delete cascade,options text not null,multi integer not null,closes integer not null);
create table votes(message_id integer not null references polls on delete cascade,user_id integer not null references users on delete cascade,option integer not null,primary key(message_id,user_id,option)) without rowid;create index votes_user on votes(user_id);
`,`
create table events(id integer primary key,server_id integer not null references servers on delete cascade,created_by integer not null references users,name text not null,details text not null,place integer references channels on delete set null,starts integer not null,told integer not null default 0);create index events_server on events(server_id,starts);create index events_told on events(told,starts);
create table going(event_id integer not null references events on delete cascade,user_id integer not null references users on delete cascade,primary key(event_id,user_id)) without rowid;create index going_user on going(user_id);
create table forwards(message_id integer primary key references messages on delete cascade,author_id integer not null references users);
`,`
create table totp(user_id integer primary key references users on delete cascade,secret text not null,active integer not null,last integer not null);
create table recovery(user_id integer not null references users on delete cascade,hash text not null,primary key(user_id,hash)) without rowid;
`,`
create table webhooks(user_id integer primary key references users,channel_id integer not null references channels on delete cascade,created_by integer not null references users,hash text not null,used integer not null);create index webhooks_channel on webhooks(channel_id);
`,`
create table sounds(id integer primary key,server_id integer not null references servers on delete cascade,name text not null,file_id text not null);create index sounds_server on sounds(server_id);
`,`
alter table members add column nick text;
`,`
create table saved(user_id integer not null references users on delete cascade,message_id integer not null references messages on delete cascade,created integer not null,primary key(user_id,message_id)) without rowid;
create index saved_message on saved(message_id);
`,`
create table keys(user_id integer not null references users on delete cascade,fingerprint text not null,public text not null,vault text not null,current integer not null,created integer not null,primary key(user_id,fingerprint)) without rowid;
alter table messages add column sealed integer not null default 0;
drop trigger messages_fts_add;drop trigger messages_fts_remove;drop trigger messages_fts_edit;
create trigger messages_fts_add after insert on messages when new.sealed=0 begin insert into messages_fts(rowid,content) values(new.id,new.content);end;
create trigger messages_fts_remove after delete on messages when old.sealed=0 begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);end;
create trigger messages_fts_forget after update of content on messages when old.sealed=0 begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);end;
create trigger messages_fts_edit after update of content on messages when new.sealed=0 begin insert into messages_fts(rowid,content) values(new.id,new.content);end;
`,`
-- Webhooks used to stay after their creator left the server. This removes the ones already left behind.
delete from webhooks where not exists(select 1 from channels c join members m on m.server_id=c.server_id where c.id=webhooks.channel_id and m.user_id=webhooks.created_by);
`,`
-- An invite can lead straight to one channel.
alter table invites add column channel_id integer references channels on delete set null;
`,`
-- Who may start a conversation with me, and who may ask to be my friend.
alter table users add column dms integer not null default 1;alter table users add column requests integer not null default 1;
`]
export function open(path){
 const db=new DatabaseSync(path)
 db.exec('pragma journal_mode=wal;pragma synchronous=normal;pragma foreign_keys=on;pragma busy_timeout=3000')
 const cache=new Map()
 const prep=sql=>{let s=cache.get(sql);if(!s)cache.set(sql,s=db.prepare(sql));return s}
 let depth=0
 const api={
  get:(sql,...a)=>prep(sql).get(...a),
  all:(sql,...a)=>prep(sql).all(...a),
  run:(sql,...a)=>prep(sql).run(...a),
  // Synchronous on purpose: no other request can interleave inside a transaction.
  tx(fn){
   if(depth)return fn()
   db.exec('begin immediate');depth++
   try{const r=fn();db.exec('commit');return r}
   catch(e){db.exec('rollback');throw e}
   finally{depth--}
  },
  close(){cache.clear();db.close()}
 }
 let version=api.get('pragma user_version').user_version
 if(version>migrations.length){db.close();throw Error('This database was created by a newer version of the app')}
 // Private messages were first tried without the two steps that now come before them.
 if(version===13&&api.get("select 1 from sqlite_master where name='keys'"))api.tx(()=>{db.exec(migrations[12]);db.exec(migrations[13]);db.exec('pragma user_version='+(version=15))})
 for(;version<migrations.length;version++)api.tx(()=>{db.exec(migrations[version]);db.exec('pragma user_version='+(version+1))})
 // Time-ordered IDs that stay inside JavaScript's safe integer range for decades.
 const epoch=Date.UTC(2026,0,1)
 let last=Math.max(...['users','servers','roles','channels','messages'].map(t=>api.get(`select coalesce(max(id),0) m from ${t}`).m))
 api.id=()=>last=Math.max(last+1,(Date.now()-epoch)*4096)
 api.time=id=>Math.floor(id/4096)+epoch
 return api
}
