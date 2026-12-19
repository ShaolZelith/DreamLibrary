DO $$
DECLARE
  target_location_id uuid := '7b1b78ef-071b-4cb2-9569-d1a5b4e9df8b';
  current_location_name text;
BEGIN
  LOCK TABLE public.locations IN SHARE ROW EXCLUSIVE MODE;

  SELECT name
  INTO current_location_name
  FROM public.locations
  WHERE id = target_location_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Location % was not found', target_location_id;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.locations
    WHERE name = 'Bibliothèque salon'
      AND id <> target_location_id
  ) THEN
    RAISE EXCEPTION 'Location "Bibliothèque salon" already exists with another ID';
  END IF;

  IF current_location_name = 'Bibliothèque de test' THEN
    UPDATE public.locations
    SET name = 'Bibliothèque salon',
        parent_id = NULL
    WHERE id = target_location_id;
  ELSIF current_location_name <> 'Bibliothèque salon' THEN
    RAISE EXCEPTION
      'Expected location % to be "Bibliothèque de test" or "Bibliothèque salon", found "%"',
      target_location_id,
      current_location_name;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.locations
    WHERE name = 'Bibliothèque bureau'
  ) THEN
    INSERT INTO public.locations (name, parent_id)
    VALUES ('Bibliothèque bureau', NULL);
  END IF;
END;
$$;
