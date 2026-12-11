-- Offline demo only: point the seeded movies at local poster files.
-- Save each poster as frontend/public/posters/<movie_id>.jpg  (1.jpg ... 10.jpg).
USE filmvault;
UPDATE MOVIE SET poster = CONCAT('/posters/', movie_id, '.jpg') WHERE movie_id BETWEEN 1 AND 10;