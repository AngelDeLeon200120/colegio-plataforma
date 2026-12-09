-- =============================================================================
-- Migración 017 — Reuniones de la administración por grado y sección
--
-- Hasta ahora toda reunión era de una clase (course_id). La administración ahora
-- también puede programar reuniones para:
--   TEACHERS: los maestros de un grado o de una sección (o todos, sin grado)
--   STUDENTS: los alumnos de un grado o de una sección (y sus familias)
-- Las reuniones de clase existentes quedan como audience = 'COURSE'.
-- Solo agrega columnas y permite course_id vacío. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

ALTER TABLE meetings
  ADD COLUMN audience ENUM('COURSE','STUDENTS','TEACHERS') NOT NULL DEFAULT 'COURSE' COMMENT 'A quién va: una clase, alumnos o maestros' AFTER school_id,
  MODIFY COLUMN course_id BIGINT UNSIGNED NULL COMMENT 'Solo reuniones de una clase',
  ADD COLUMN grade_level_id BIGINT UNSIGNED NULL COMMENT 'Alumnos o maestros de este grado' AFTER course_id,
  ADD COLUMN section_id BIGINT UNSIGNED NULL COMMENT 'Solo esta sección del grado' AFTER grade_level_id,
  ADD KEY ix_meetings_audience (school_id, audience, starts_at),
  ADD CONSTRAINT ck_meetings_audience CHECK (
       (audience = 'COURSE'   AND course_id IS NOT NULL AND grade_level_id IS NULL AND section_id IS NULL)
    OR (audience = 'STUDENTS' AND course_id IS NULL AND grade_level_id IS NOT NULL)
    OR (audience = 'TEACHERS' AND course_id IS NULL AND (section_id IS NULL OR grade_level_id IS NOT NULL))
  ),
  ADD CONSTRAINT fk_meetings_grade   FOREIGN KEY (school_id, grade_level_id) REFERENCES grade_levels (school_id, id),
  ADD CONSTRAINT fk_meetings_section FOREIGN KEY (school_id, section_id) REFERENCES sections (school_id, id);
