-- Bunny Stream webhooks can arrive out of order and are retried with the same
-- body (docs: bunny.net/docs/stream/webhooks). Record the Timestamp of the last
-- applied event per video so an older event never overwrites a newer state.
alter table public.lesson_media
  add column video_event_at timestamptz;

comment on column public.lesson_media.video_event_at is
  'Timestamp of the newest Bunny webhook event applied to this video; older deliveries are ignored.';
