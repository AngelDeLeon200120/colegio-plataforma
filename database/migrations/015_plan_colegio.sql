-- =============================================================================
-- Migración 015 — Plan de cada colegio (Estándar o Premium)
--
-- Todos los colegios empiezan en Estándar. Premium cambia el estilo de la página
-- de inicio de sesión. Lo cambia el dueño de la plataforma en la base:
--   UPDATE schools SET plan = 'PREMIUM' WHERE slug = 'demo';
-- Solo agrega una columna. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

ALTER TABLE schools
  ADD COLUMN plan ENUM('STANDARD','PREMIUM') NOT NULL DEFAULT 'STANDARD' COMMENT 'Plan contratado: cambia el estilo del inicio de sesión' AFTER status;
