-- =============================================================================
-- Migración 014 — Mensajes: a quién va dirigido y archivos adjuntos
--
-- La familia o el estudiante elige a quién escribe: a un docente del estudiante
-- (lo ven ese docente y la administración) o solo a la administración. Los hilos
-- que ya existían quedan como antes: los ven todos los docentes de la sección.
-- Cada mensaje puede llevar archivos adjuntos (hasta 5).
-- Solo agrega columnas y una tabla. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

ALTER TABLE message_threads
  ADD COLUMN audience ENUM('SECTION_STAFF','TEACHER','ADMIN') NOT NULL DEFAULT 'SECTION_STAFF'
    COMMENT 'Quién del personal lo ve: los docentes de la sección, un docente elegido o solo la administración' AFTER section_id,
  ADD COLUMN recipient_id BIGINT UNSIGNED NULL COMMENT 'Docente elegido (audience TEACHER)' AFTER audience,
  ADD CONSTRAINT fk_message_threads_recipient FOREIGN KEY (school_id, recipient_id) REFERENCES users (school_id, id),
  ADD CONSTRAINT ck_message_threads_recipient CHECK ((audience = 'TEACHER') = (recipient_id IS NOT NULL));

ALTER TABLE files
  MODIFY purpose ENUM('ACTIVITY_RESOURCE','SUBMISSION','GRADE_IMPORT','AVATAR','PAYMENT_RECEIPT','POST_IMAGE','STAFF_CHAT','MESSAGE') NOT NULL;

CREATE TABLE IF NOT EXISTS message_attachments (
  school_id   BIGINT UNSIGNED  NOT NULL,
  message_id  BIGINT UNSIGNED  NOT NULL,
  file_id     BIGINT UNSIGNED  NOT NULL,
  sort_order  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (message_id, file_id),
  KEY ix_message_attachments_file (school_id, file_id),
  CONSTRAINT fk_message_attachments_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
  CONSTRAINT fk_message_attachments_file FOREIGN KEY (school_id, file_id) REFERENCES files (school_id, id)
) ENGINE=InnoDB;
