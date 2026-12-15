-- Run against a disposable database with the resume migration applied.
begin;

do $$
declare
  first_id constant uuid := 'd043fea5-1ff3-4c82-a912-1ba5ed62ae61';
  second_id constant uuid := '27906912-266b-420b-9fc3-fbdfade704ec';
  first_path constant text := 'versions/' || first_id::text || '.pdf';
  second_path constant text := 'versions/' || second_id::text || '.pdf';
  first_version integer;
  second_version integer;
begin
  assert not has_table_privilege('anon', 'public.resume_versions', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.resume_versions', 'SELECT');
  assert not has_function_privilege('authenticated',
    'public.activate_resume_version(uuid, text, text, integer)', 'EXECUTE');

  -- Storage metadata fixtures stand in for the server's completed PDF uploads.
  insert into storage.objects (bucket_id, name, metadata)
    values ('portfolio-resumes', first_path, '{"size":120}');
  select version into first_version
    from public.activate_resume_version(first_id, first_path, 'original.pdf', 120);

  begin
    perform public.activate_resume_version(second_id, second_path, 'replacement.pdf', 150);
    raise exception 'A replacement without a storage object was accepted';
  exception when no_data_found then
    assert (select id = first_id from public.resume_versions where active);
    assert not exists (select 1 from public.resume_versions where id = second_id);
  end;

  insert into storage.objects (bucket_id, name, metadata)
    values ('portfolio-resumes', second_path, '{"size":150}');
  select version into second_version
    from public.activate_resume_version(second_id, second_path, 'replacement.pdf', 150);
  assert second_version > first_version;
  assert (select id = second_id from public.resume_versions where active);
  assert (select count(*) = 2 from public.resume_versions);

  begin
    update public.resume_versions set active = true where id = first_id;
    raise exception 'The table allowed a second active version';
  exception when unique_violation then
    null;
  end;

  perform public.activate_resume_version(first_id);
  assert (select id = first_id from public.resume_versions where active);

  -- A retried publish keeps its original version and leaves the restored version active.
  assert not (select active from public.activate_resume_version(second_id, second_path, 'replacement.pdf', 150));
  assert (select id = first_id from public.resume_versions where active);
  assert (select count(*) = 2 from public.resume_versions);
end;
$$;

rollback;
