create table private.owner_info_email (
  id smallint primary key check (id = 1),
  recipient text not null,
  subject text not null,
  body_prefix text not null
);

insert into private.owner_info_email (id, recipient, subject, body_prefix)
values (1, 'ana@visuriweb.com', 'Visuri Web', 'Accesari reale pagina : ');
