-- =============================================================================
-- Migración 016 — Super admin de la plataforma
--
-- Cuentas de los dueños de la plataforma, separadas de los usuarios de los
-- colegios: no tienen school_id y usan su propio inicio de sesión (/plataforma).
-- Desde su panel crean colegios, cambian el plan, suspenden o reactivan y
-- restablecen la contraseña del administrador de un colegio.
--
-- La primera cuenta se crea con el comando:
--   npm run crear-superadmin      (en backend/, pide los datos y la contraseña)
-- Solo agrega tablas. Se aplica UNA sola vez.
-- =============================================================================

USE colegio_saas;

CREATE TABLE IF NOT EXISTS platform_admins (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email          VARCHAR(190)    NOT NULL,
  password_hash  VARCHAR(255)    NOT NULL,
  first_name     VARCHAR(80)     NOT NULL,
  last_name      VARCHAR(80)     NOT NULL,
  status         ENUM('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
  token_version  INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT 'Incrementar invalida todos sus JWT',
  last_login_at  DATETIME        NULL,
  created_by     BIGINT UNSIGNED NULL,
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_platform_admins_email (email),
  CONSTRAINT fk_platform_admins_creator FOREIGN KEY (created_by) REFERENCES platform_admins (id)
) ENGINE=InnoDB;

-- Sesiones del panel: solo se guarda el hash del token de la cookie
CREATE TABLE IF NOT EXISTS platform_sessions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id     BIGINT UNSIGNED NOT NULL,
  token_hash   CHAR(64)        NOT NULL,
  expires_at   DATETIME        NOT NULL,
  revoked_at   DATETIME        NULL,
  ip           VARCHAR(45)     NULL,
  user_agent   VARCHAR(255)    NULL,
  created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_platform_sessions_hash (token_hash),
  KEY ix_platform_sessions_admin (admin_id, revoked_at),
  CONSTRAINT fk_platform_sessions_admin FOREIGN KEY (admin_id) REFERENCES platform_admins (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Registro de lo que hace cada super admin (crear colegio, cambiar plan, etc.)
CREATE TABLE IF NOT EXISTS platform_audit (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id    BIGINT UNSIGNED NOT NULL,
  action      VARCHAR(40)     NOT NULL,
  school_id   BIGINT UNSIGNED NULL,
  details     JSON            NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_platform_audit_school (school_id, created_at),
  CONSTRAINT fk_platform_audit_admin FOREIGN KEY (admin_id) REFERENCES platform_admins (id),
  CONSTRAINT fk_platform_audit_school FOREIGN KEY (school_id) REFERENCES schools (id)
) ENGINE=InnoDB;
