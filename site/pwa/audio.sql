-- 聞き流しの音声パックを置く「非公開の保管場所」を作る。Supabase の SQL Editor に貼って1回だけ実行する。
-- 読み書きできるのは、だいきのアカウントだけ（public.is_daiki() で判定。kouryaku_docs と同じ）。
insert into storage.buckets (id, name, public) values ('kouryaku-audio', 'kouryaku-audio', false)
  on conflict (id) do update set public = false;
drop policy if exists "kouryaku audio read" on storage.objects;
drop policy if exists "kouryaku audio write" on storage.objects;
drop policy if exists "kouryaku audio update" on storage.objects;
create policy "kouryaku audio read" on storage.objects for select to authenticated using (bucket_id = 'kouryaku-audio' and public.is_daiki());
create policy "kouryaku audio write" on storage.objects for insert to authenticated with check (bucket_id = 'kouryaku-audio' and public.is_daiki());
create policy "kouryaku audio update" on storage.objects for update to authenticated using (bucket_id = 'kouryaku-audio' and public.is_daiki());
