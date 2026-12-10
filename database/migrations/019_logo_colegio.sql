-- =============================================================================
-- Migración 019 — Logo del colegio
--
-- El super admin puede subir un logo al crear el colegio. Se guarda como un
-- archivo más (tabla files, propósito SCHOOL_LOGO) y el colegio lo apunta con
-- logo_file_id. Sin logo, el encabezado sigue mostrando el birrete.
-- Agrega un valor al ENUM de files.purpose y una columna. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

ALTER TABLE files
  MODIFY COLUMN purpose ENUM('ACTIVITY_RESOURCE','SUBMISSION','GRADE_IMPORT','AVATAR','PAYMENT_RECEIPT','POST_IMAGE','STAFF_CHAT','MESSAGE','SCHOOL_LOGO') NOT NULL;

ALTER TABLE schools
  ADD COLUMN logo_file_id BIGINT UNSIGNED NULL COMMENT 'Logo del encabezado (files)' AFTER plan,
  ADD CONSTRAINT fk_schools_logo FOREIGN KEY (id, logo_file_id) REFERENCES files (school_id, id);
