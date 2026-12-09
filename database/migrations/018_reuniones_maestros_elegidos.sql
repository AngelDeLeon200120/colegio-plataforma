-- =============================================================================
-- Migración 018 — Reuniones con maestros elegidos uno por uno
--
-- En una reunión para maestros, la administración puede invitar a todos o
-- marcar a quiénes sí. Si la reunión tiene filas aquí, solo esos maestros la
-- ven y reciben el aviso; si no tiene, se invita según grado y sección (o a todos).
-- Solo agrega una tabla. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

CREATE TABLE IF NOT EXISTS meeting_invitees (
  school_id   BIGINT UNSIGNED NOT NULL,
  meeting_id  BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (meeting_id, user_id),
  KEY ix_meeting_invitees_user (school_id, user_id),
  CONSTRAINT fk_meeting_invitees_meeting FOREIGN KEY (school_id, meeting_id) REFERENCES meetings (school_id, id),
  CONSTRAINT fk_meeting_invitees_user    FOREIGN KEY (school_id, user_id) REFERENCES users (school_id, id)
) ENGINE=InnoDB;
