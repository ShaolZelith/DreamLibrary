ALTER TABLE public.works
ADD COLUMN is_consulted boolean NOT NULL DEFAULT false;

ALTER TABLE public.works
ADD CONSTRAINT works_reading_status_valid
CHECK (NOT is_consulted OR is_read IS NULL);
