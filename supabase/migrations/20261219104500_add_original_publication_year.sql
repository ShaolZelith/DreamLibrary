ALTER TABLE public.works
ADD COLUMN original_publication_year integer;

ALTER TABLE public.works
ADD CONSTRAINT works_original_publication_year_valid
CHECK (
  original_publication_year IS NULL OR
  original_publication_year BETWEEN 1 AND 9999
);
