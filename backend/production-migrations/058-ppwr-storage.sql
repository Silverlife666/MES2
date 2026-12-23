begin;
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany projekt firmowy';
 end if;
end $$;
drop policy if exists "PPWR images: owner can read" on storage.objects;
drop policy if exists "PPWR images: owner can upload" on storage.objects;
drop policy if exists "PPWR images: MES read" on storage.objects;
drop policy if exists "PPWR images: MES upload" on storage.objects;
create policy "PPWR images: MES read" on storage.objects for select to authenticated
 using (bucket_id='ppwr-images' and mes2.has_permission('module.ppwr.access'));
create policy "PPWR images: MES upload" on storage.objects for insert to authenticated
 with check (bucket_id='ppwr-images' and (storage.foldername(name))[1]=auth.uid()::text
 and mes2.has_permission('module.ppwr.access') and mes2.has_permission('ppwr.document.edit'));
commit;
