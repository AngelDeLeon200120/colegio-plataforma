-- =============================================================================
-- Migración 013 — Gravedad de los reportes de conducta (Leve, Moderado, Grave)
--
-- Cada reporte lleva su gravedad. Los que ya existían quedan como Leve. Un reporte
-- Grave abre de inmediato el seguimiento para citar a la familia; el seguimiento
-- guarda por qué se abrió (al llegar a 3 reportes o por un reporte grave).
-- Solo agrega columnas. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

ALTER TABLE conduct_reports
  ADD COLUMN severity ENUM('LEVE','MODERADO','GRAVE') NOT NULL DEFAULT 'LEVE' COMMENT 'Gravedad del reporte' AFTER category;

ALTER TABLE conduct_followups
  ADD COLUMN reason ENUM('UMBRAL','GRAVE') NOT NULL DEFAULT 'UMBRAL' COMMENT 'Se abrió al llegar a 3 reportes o por un reporte grave' AFTER report_count;
