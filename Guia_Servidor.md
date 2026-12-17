# Guía del servidor — Plataforma Colegio

Esta guía explica cómo está montada la plataforma en el servidor Ubuntu y cómo repetirlo desde cero, aunque nunca hayas administrado un servidor. Cada comando lleva antes una línea `# Explicación:` que dice qué hace.

Los archivos de configuración y los scripts están en la carpeta [`deploy/`](deploy/) del proyecto. Esta guía explica qué hace cada uno; si cambias uno, actualiza también esta guía.

---

## 1. Qué hay en el servidor

| Dato | Valor |
|---|---|
| Sistema | Ubuntu 26.04.1 LTS (kernel 7.0), servidor físico |
| Equipo | Disco de 1 TB (desde diciembre de 2026; antes, el HP Compaq con SSD de 240 GB en 192.168.0.9) |
| Nombre | `edu` |
| Red | IP fija `192.168.0.5/24`: reservada en el router para su MAC y fijada en Ubuntu (sección 5), puerta de enlace `192.168.0.1` |
| Dirección de la plataforma | **https://192.168.0.5** dentro de la red; **https://tecnoedu.site** por internet (sección 8.3) |
| Usuario para administrar | `edu` (entra por SSH con llave) |
| Zona horaria del sistema | UTC (la plataforma calcula las horas con la zona del colegio, America/Guatemala) |

### Cómo encajan las piezas

```
 Navegador ──HTTPS 443──▶ Nginx ──┬─ /            → página compilada (archivos de /srv/colegio/current/frontend/dist)
 (computadora o teléfono)          ├─ /api/        → API Node.js en 127.0.0.1:4000
                                    └─ /socket.io/  → tiempo real (WebSocket) en la misma API
                                                          │
                                                          ▼
                                              MySQL 8.4 en 127.0.0.1:3306 (base colegio_saas)
```

- **Nginx** es la única puerta de entrada. Recibe en el 80 (solo para redirigir a HTTPS y entregar el certificado de la CA) y en el 443.
- **La API** (Node.js 22) corre como servicio de systemd con el usuario `colegio`, que no puede iniciar sesión ni usar `sudo`.
- **MySQL** solo escucha dentro del servidor; desde la red no se puede entrar.
- **El firewall (UFW)** solo deja pasar SSH (22), HTTP (80) y HTTPS (443).

---

## 2. Carpetas y archivos importantes

| Ruta | Qué es | Dueño y permisos |
|---|---|---|
| `/srv/colegio/releases/<commit>/` | Cada versión publicada (se guardan las 5 últimas) | root, solo lectura para los demás |
| `/srv/colegio/current` | Enlace a la versión en uso | root |
| `/srv/colegio/uploads/` | Archivos subidos (material, entregas, adjuntos) | `colegio`, 750 |
| `/etc/colegio/api.env` | Configuración y secretos de la API | root:colegio, 640 |
| `/etc/colegio/pki/` | Autoridad certificadora (CA) y certificado del servidor | root, 700 (llaves 600) |
| `/var/www/colegio-ca/colegio-ca.crt` | Copia pública del certificado de la CA | 644 |
| `/var/backups/colegio/` | Respaldos diarios | root, 700 |
| `/etc/nginx/sites-available/colegio` | Sitio de Nginx (copia de `deploy/nginx/colegio.conf`) | root |
| `/etc/systemd/system/colegio-api.service` | Servicio de la API | root |
| `/etc/systemd/system/colegio-respaldo.{service,timer}` | Respaldo diario | root |
| `/usr/local/sbin/colegio-respaldo` | Script de respaldo (copia de `deploy/scripts/respaldo.sh`) | root, 750 |

---

## 3. SSH y secretos

### Acceso por llave
Desde la computadora de administración se entra con una llave SSH propia de este servidor, sin escribir contraseña:

```powershell
# Explicación: abre una consola en el servidor usando la llave colegio_server_ed25519 (está en la carpeta .ssh de tu usuario de Windows)
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5
```

Para autorizar la llave en un servidor nuevo (se escribe la contraseña del servidor una sola vez):

```powershell
# Explicación: agrega la llave pública a ~/.ssh/authorized_keys del usuario edu
Get-Content "$env:USERPROFILE\.ssh\colegio_server_ed25519.pub" | ssh edu@192.168.0.5 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

La llave privada (`colegio_server_ed25519`, sin `.pub`) **no se comparte ni se sube a Git**: quien la tenga puede entrar al servidor.

### Entrar desde fuera de la red del colegio

Desde otra red (la casa, otro colegio) la IP 192.168.0.9 no se alcanza. Para administrar el servidor desde fuera se usa el mismo túnel de Cloudflare, con la dirección **ssh.tecnoedu.site** protegida por **Cloudflare Access**. No se abre ningún puerto del router.

Para entrar se necesitan dos cosas a la vez:
1. Iniciar sesión en Cloudflare Access con un correo autorizado. Cloudflare manda un código a ese correo.
2. La llave SSH de siempre.

Sin las dos, no se llega al servidor.

**Configuración en Cloudflare (una vez).** El orden importa: primero la protección (Access), después la dirección. Así ssh.tecnoedu.site nunca queda abierta sin protección.

1. **Access.** Zero Trust → *Access controls* → **Applications** → *Add an application* → **Self-hosted**:
   - Application name: `SSH servidor colegio`
   - Public hostname: subdomain `ssh`, domain `tecnoedu.site`
   - Session duration: `24 hours`
   - Policy: nombre `Solo administradores`, Action **Allow**, *Include* → **Emails** → el correo o los correos de quienes administran.
   - Login method: **One-time PIN** (código al correo).
   - Guardar.
2. **Ruta en el túnel.** *Networks* → **Tunnels** → `colegio` → **Routes** → *Add route* → **Published application**:
   - Subdomain `ssh`, Domain `tecnoedu.site`
   - Service URL: `ssh://localhost:22`
   - Add route.

**En cada computadora que vaya a entrar desde fuera (una vez):**

```powershell
# Explicación: instala cloudflared desde el repositorio oficial de winget (se salta si ya está instalado)
winget install --id Cloudflare.cloudflared
```

```powershell
# Explicación: agrega el nombre colegio-remoto a la configuración de SSH de esta computadora (desde la carpeta del proyecto, en una ventana nueva de PowerShell)
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\configurar-acceso-remoto.ps1
```

La llave `colegio_server_ed25519` tiene que estar también en la carpeta `.ssh` de esa computadora.

**Uso.** `colegio-remoto` reemplaza a `192.168.0.9`. La primera vez de cada día se abre el navegador para pedir el código de Cloudflare.

```powershell
# Explicación: abre una consola en el servidor desde cualquier red
ssh colegio-remoto
```

```powershell
# Explicación: publica una versión desde fuera de la red
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\publicar.ps1 -Servidor edu@colegio-remoto
```

En los demás comandos de esta guía se cambia `-i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5` por `colegio-remoto`. Por ejemplo, `scp archivo colegio-remoto:/tmp/`.

**TablePlus desde fuera.** TablePlus para Windows no acepta bien la llave ed25519 (pide una passphrase que no existe), así que el túnel lo hace el SSH de Windows. Se abre esta ventana y se deja abierta mientras se usa TablePlus:

```powershell
# Explicación: el puerto 3307 de esta computadora (solo ella puede usarlo) lleva al MySQL del servidor, pasando por Cloudflare Access
ssh -N -L 3307:127.0.0.1:3306 colegio-remoto
```

En TablePlus la conexión va **sin Over SSH**: Host `127.0.0.1`, Port `3307`, User `consulta`, la contraseña de `consulta` y Database `colegio_saas`. Conviene ponerle Tag `production` para no confundirla con la base local.

**Quitar el acceso** (por ejemplo, si se pierde una computadora): en *Access controls → Applications → SSH servidor colegio* se quita ese correo de la política. Si la llave SSH estaba en esa computadora, también se cambia la llave del servidor.

### Secretos
- La **contraseña de la base** (`DB_PASSWORD`) y la **clave de las sesiones** (`JWT_ACCESS_SECRET`) se generan al azar en el propio servidor (script `preparar-servidor.sh`) y solo están en `/etc/colegio/api.env`. No están en Git, ni en scripts, ni se muestran en pantalla.
- MySQL `root` entra solo desde el servidor y con `sudo` (autenticación por socket), sin contraseña guardada en ningún lado.
- La llave de la CA (`/etc/colegio/pki/ca.key`) solo la puede leer root y nunca sale del servidor.

Para ver la configuración (sin compartirla):

```bash
# Explicación: muestra la configuración de la API; solo root puede leerla porque trae la contraseña de la base
sudo cat /etc/colegio/api.env
```

Si cambias algo en ese archivo, reinicia la API (sección 7).

### sudo
- `sudo` pide la contraseña de `edu` para todo, **salvo un comando**: `/usr/local/sbin/colegio-instalar-version`, el instalador de versiones. Así `publicar.ps1` funciona sin contraseña.
- El permiso está en `/etc/sudoers.d/90-colegio-publicar` y lo crea `preparar-servidor.sh`. Quien tenga la llave SSH puede publicar versiones, y una versión puede traer cualquier código, así que **la llave privada debe cuidarse** como una contraseña de administrador.
- Durante la instalación inicial (1 de diciembre de 2026) existió un permiso temporal amplio (`/etc/sudoers.d/90-colegio-deploy`); ya se borró.

```bash
# Explicación: muestra qué puede hacer edu con sudo
sudo -l
```

---

## 4. HTTPS con autoridad certificadora (CA) propia

En modo producción la cookie de sesión es `Secure`: el navegador solo la envía por HTTPS. Como la plataforma vive en una IP de la red local, se usa una **CA propia**:

- El script de preparación crea la CA (`ca.crt`/`ca.key`, válida 10 años) y con ella firma el certificado del servidor para la IP del servidor (válido 825 días; la fecha exacta se ve con `sudo openssl x509 -in /etc/colegio/pki/servidor.crt -noout -enddate`).
- Cada equipo que vaya a usar la plataforma debe **confiar en la CA una sola vez**. Después, el candado aparece normal y no hay advertencias.

### Instalar la CA en cada equipo

El certificado se descarga desde **http://192.168.0.9/ca.crt** (por HTTP, a propósito: todavía no se confía en el HTTPS).

**Windows** (cada usuario de la computadora):

```powershell
# Explicación: descarga el certificado de la CA del servidor
Invoke-WebRequest http://192.168.0.5/ca.crt -OutFile "$env:TEMP\colegio-ca.crt"
```

```powershell
# Explicación: lo agrega a las autoridades de confianza del usuario actual; Windows pide confirmarlo en una ventana
certutil -user -addstore Root "$env:TEMP\colegio-ca.crt"
```

Luego cierra y vuelve a abrir el navegador (Chrome y Edge usan el almacén de Windows).

**Android:** abre `http://192.168.0.9/ca.crt` en el teléfono → se descarga → Ajustes → Seguridad → Más ajustes de seguridad → Cifrado y credenciales → Instalar un certificado → **Certificado de CA** → elige `ca.crt`. (Los nombres del menú cambian un poco según la marca.)

**iPhone / iPad:** abre `http://192.168.0.9/ca.crt` en Safari → Permitir → Ajustes → Perfil descargado → Instalar. Después: Ajustes → General → Información → **Ajustes de confianza de certificados** → activa "CA Plataforma Colegio".

**Mac:** descarga el archivo, ábrelo (se agrega a Llavero), haz doble clic en "CA Plataforma Colegio" → Confiar → "Confiar siempre".

### Renovar el certificado del servidor (antes de marzo de 2029) o si cambia la IP
El script de preparación lo vuelve a generar si falta o si la IP no coincide. Para renovarlo antes de que venza:

```bash
# Explicación: borra el certificado del servidor (la CA se conserva, así los equipos no tienen que reinstalar nada)
sudo rm /etc/colegio/pki/servidor.crt /etc/colegio/pki/servidor.key
```

```bash
# Explicación: vuelve a correr la preparación, que crea un certificado nuevo con la IP indicada y recarga Nginx
cd ~/deploy && sudo bash scripts/preparar-servidor.sh 192.168.0.5
```

---

## 5. Red y firewall

- La IP `192.168.0.5` está fija de dos maneras, para que no cambie aunque el router se reinicie o se cambie:
  1. **En el router**, reservada para la MAC del servidor. El router es un ARRIS TG2482A de Tigo (http://192.168.0.1): LAN Setup → Client List → *Reserved IP Client List*. Ahí también está reservada la 192.168.0.10 del balanceador (MAC `00:21:70:6e:d9:d6`).
  2. **En Ubuntu**, con [`fijar-ip.sh`](deploy/scripts/fijar-ip.sh). Escribe `/etc/netplan/90-ip-fija.yaml` (IP, puerta de enlace `192.168.0.1` y DNS), que manda sobre el `dhcp4: true` del instalador. Solo la fija si el equipo ya tiene esa IP, y al final comprueba que haya salida a internet.
- Por qué las dos: el servidor anterior (.9) solo dependía del DHCP y en diciembre de 2026 el router le cambió la IP a .11. Si la IP cambiara, la plataforma dejaría de abrir en esa dirección y el certificado no coincidiría.

```bash
# Explicación: en el servidor, desde la carpeta deploy: deja fija la IP 192.168.0.5 y muestra la MAC (para reservarla en el router)
cd ~/deploy && sudo bash scripts/fijar-ip.sh 192.168.0.5
```

```bash
# Explicación: si algún día hay que volver a la IP automática del router
sudo rm /etc/netplan/90-ip-fija.yaml && sudo netplan apply
```

Firewall (UFW):

| Regla | Para qué |
|---|---|
| Entrante bloqueado por defecto | Nada entra si no está permitido |
| `OpenSSH` (22/tcp) | Administración por SSH |
| `Nginx Full` (80 y 443/tcp) | La plataforma |
| Saliente permitido | Actualizaciones de Ubuntu |

```bash
# Explicación: muestra las reglas activas del firewall
sudo ufw status verbose
```

Los puertos **4000** (API) y **3306** (MySQL) no están abiertos: solo se usan dentro del servidor.

---

## 6. MySQL

- Versión 8.4 (paquete `mysql-server` de Ubuntu), escucha en `127.0.0.1:3306` (`bind-address` en `/etc/mysql/mysql.conf.d/mysqld.cnf`).
- Base `colegio_saas` en `utf8mb4`.
- Usuario de la aplicación `colegio_app@localhost`, solo con permisos sobre `colegio_saas`.
- Usuario de consulta `consulta@localhost`: **solo lectura** de `colegio_saas`, para revisar datos desde la computadora (abajo).
- La API trabaja todas las fechas en UTC (`SET time_zone = '+00:00'` en cada conexión).

```bash
# Explicación: abre la consola de MySQL como administrador (entra por el socket local, sin contraseña)
sudo mysql colegio_saas
```

### Consultar la base desde la computadora (TablePlus, solo lectura)

MySQL no está abierto a la red. Para verlo desde la computadora, TablePlus entra primero al servidor por SSH y desde ahí se conecta a MySQL. Se usa el usuario `consulta`, que **solo puede leer**: un error en TablePlus no puede cambiar ni borrar nada de la plataforma. Dentro de la red del colegio entra directo. Desde fuera, ver "Entrar desde fuera de la red del colegio" (sección 3).

**1. Crear el usuario (una vez).** Desde PowerShell, en la carpeta del proyecto. Pide la contraseña de sudo y al final muestra la contraseña del usuario `consulta` **una sola vez**:

```powershell
# Explicación: copia el script al servidor
scp -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" deploy/scripts/usuario-consulta.sh edu@192.168.0.5:/tmp/
```

```powershell
# Explicación: crea el usuario de solo lectura y borra el script de /tmp
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "sudo bash /tmp/usuario-consulta.sh; rm -f /tmp/usuario-consulta.sh"
```

Si se pierde la contraseña, se vuelve a ver con `sudo cat /etc/colegio/consulta.env` en el servidor. También se puede volver a correr el script, que genera una nueva y deja de servir la anterior.

**2. Conexión en TablePlus.** *Create a new connection* → **MySQL**:

| Campo | Valor |
|---|---|
| Name | `Servidor (solo lectura)` |
| Host / Port | `127.0.0.1` / `3306` |
| User / Password | `consulta` / la contraseña del paso 1 |
| Database | `colegio_saas` |
| **Over SSH** | activado |
| Server / Port | `192.168.0.5` / `22` |
| User | `edu` |
| Use SSH key | activado; *Import a private key* → `C:\Users\<tu usuario>\.ssh\colegio_server_ed25519` (el archivo **sin** `.pub`) |

Con **Test** debe salir todo en verde; luego **Connect**. Para cambiar datos de verdad se usa la plataforma, o `sudo mysql colegio_saas` en el servidor con mucho cuidado y después de un respaldo (`sudo colegio-respaldo`).

La conexión **LOCAL** de TablePlus (`127.0.0.1`, puerto `3399`) es la base de desarrollo de la computadora: solo responde con la plataforma local encendida (acceso "Levantar").

### Plan de cada colegio (Estándar o Premium)
El plan está en la columna `schools.plan` (migración 015). Todos empiezan en Estándar. Premium cambia la presentación, no lo que se puede hacer: la página de inicio de sesión (tarjeta de vidrio sobre fondo oscuro con el logo de EDUBIT, ondas de luz al pulsar Entrar y la tarjeta que estalla en fragmentos al entrar; aparece al escribir el código de ese colegio) y la plataforma por dentro: barra superior y menú lateral en azul con bordes dorados, y las páginas en claro sobre fondo crema con botones y detalles cian, con transiciones suaves entre páginas y al abrir menús y ventanas. Si el equipo tiene activada la opción de reducir movimiento, no hay animaciones. Al imprimir (boletas y recibos) se usan los colores claros de siempre. Las personas ya conectadas ven el cambio la próxima vez que inicien sesión o recarguen la página.

Qué incluye cada plan:

| Función | Estándar | Premium |
|---|---|---|
| Inicio, cursos, actividades y entregas, cuadro de notas, mensajes, notificaciones, administración de personas y estructura | Sí | Sí |
| Asistencia (y su columna en el cuadro de notas) | No | Sí |
| Reportes de conducta (personal, familia y estudiante) | No | Sí |
| Chat de docentes | No | Sí |
| Reuniones virtuales y Calendario | No | Sí |
| Finanzas (administración) y Pagos (familia), con sus recordatorios y el aviso de pago pendiente en el cuadro de notas | No | Sí |
| Resumen del estudiante | No | Sí |

En Estándar esas opciones aparecen en el menú en gris con la etiqueta "Premium" y la API las rechaza (`403 PLAN_PREMIUM_REQUIRED`). Los datos que ya existían no se borran: vuelven a verse si el colegio pasa a Premium. El servidor guarda el plan de cada colegio en memoria durante 30 segundos, así que un cambio puede tardar hasta medio minuto en aplicarse. La administración del colegio no puede cambiarlo; lo cambia el dueño de la plataforma:

```bash
# Explicación: pasa el colegio con código "demo" a Premium (cambia demo por el código del colegio)
sudo mysql colegio_saas -e "UPDATE schools SET plan = 'PREMIUM' WHERE slug = 'demo'"
```

```bash
# Explicación: lo regresa a Estándar
sudo mysql colegio_saas -e "UPDATE schools SET plan = 'STANDARD' WHERE slug = 'demo'"
```

```bash
# Explicación: muestra el plan de cada colegio
sudo mysql colegio_saas -e "SELECT slug, name, plan FROM schools"
```

### Panel de la plataforma (super admin)
Desde la migración 016 los colegios se administran desde el navegador, sin tocar la base de datos: `https://<servidor>/plataforma`. Ahí se crean colegios (nombre, código de acceso, plan Estándar o Premium, ciclo lectivo y primer administrador), se cambia el plan, se suspende o reactiva un colegio y se restablece la contraseña de su administrador. El botón "Restablecer" de cada colegio borra para siempre toda su actividad (publicaciones de Inicio, mensajes, chat de docentes, notificaciones, tareas y entregas, notas, asistencia, reportes de conducta, reuniones, calendario, cobros, pagos y archivos subidos), quita el logo y deja los días de clase de lunes a viernes. Conserva las personas, los grados, las secciones, los cursos, las materias y los conceptos de cobro. Primero muestra un aviso y luego pide la contraseña del super admin que lo hace; si algo falla no se borra nada, y en `platform_audit` queda cuántos registros se borraron de cada tabla. Los colegios no se borran, solo se suspenden. Las cuentas del panel son distintas a las de los colegios y cada acción queda registrada en la tabla `platform_audit`.

La primera cuenta se crea una sola vez en el servidor. El comando pide nombre, correo y contraseña (mínimo 6 caracteres); la contraseña no se muestra al escribirla ni se guarda en ningún archivo, solo su hash en la base:

```bash
# Explicación: como el usuario colegio, carga la configuración de la API y crea la primera cuenta de super admin (pide los datos en pantalla)
sudo -u colegio bash -c 'set -a && . /etc/colegio/api.env && set +a && cd /srv/colegio/current/backend && node scripts/create-platform-admin.js'
```

Las demás cuentas se crean desde el panel, en la pestaña "Super admins" (muestra una contraseña temporal una sola vez). Cada quien cambia su contraseña con el botón "Mi contraseña" de arriba del panel; al hacerlo se cierran sus sesiones en otros equipos. Si alguien olvida la suya, otro super admin la restablece con el botón "Restablecer" de esa tabla: se genera una contraseña temporal y se cierran todas sus sesiones.

```bash
# Explicación: muestra las últimas acciones hechas desde el panel
sudo mysql colegio_saas -e "SELECT a.created_at, p.email, a.action, s.slug, a.details FROM platform_audit a JOIN platform_admins p ON p.id = a.admin_id LEFT JOIN schools s ON s.id = a.school_id ORDER BY a.id DESC LIMIT 20"
```

Los comandos `UPDATE schools SET plan …` de arriba siguen funcionando como respaldo, pero lo normal es usar el panel.

### Migraciones
Cuando el proyecto traiga una migración nueva en `database/migrations/`, se aplica una sola vez:

```bash
# Explicación: aplica la migración 0NN a la base (cambia NN por el número); antes conviene correr un respaldo
sudo colegio-respaldo && sudo mysql colegio_saas < ~/0NN_nombre.sql
```

(El archivo `.sql` se copia al servidor con `scp`.)

---

## 7. La API (systemd)

Servicio `colegio-api` ([`deploy/systemd/colegio-api.service`](deploy/systemd/colegio-api.service)):
- Corre `node src/server.js` en `/srv/colegio/current/backend` con el usuario `colegio`.
- Lee su configuración de `/etc/colegio/api.env`.
- Arranca después de MySQL, al encender el servidor, y se reinicia sola si se cae.
- Está "encerrada": no puede escribir en el sistema salvo en `/srv/colegio/uploads`.
- Las tareas programadas (recordatorios, activación de unidades) corren dentro de la API (`JOBS_ENABLED=true`).

```bash
# Explicación: muestra si la API está corriendo
systemctl status colegio-api
```

```bash
# Explicación: muestra el registro de la API en vivo (Ctrl+C para salir)
journalctl -u colegio-api -f
```

```bash
# Explicación: reinicia la API (por ejemplo, después de cambiar /etc/colegio/api.env)
sudo systemctl restart colegio-api
```

```bash
# Explicación: comprueba que la API responde
curl -s http://127.0.0.1:4000/api/v1/health
```

---

## 8. Nginx

Sitio [`deploy/nginx/colegio.conf`](deploy/nginx/colegio.conf):
- Puerto 80: entrega `/ca.crt` y redirige todo lo demás a HTTPS.
- Puerto 443: TLS 1.2/1.3 con el certificado de la CA propia; sirve la página compilada; reenvía `/api/` y `/socket.io/` (con WebSocket) a `127.0.0.1:4000`.
- Subidas de hasta 110 MB (5 archivos de 20 MB por entrega).
- Los archivos de `/assets/` se guardan en el navegador un año (su nombre cambia en cada versión); el resto no se guarda, para que cada publicación se vea al momento.

```bash
# Explicación: revisa que la configuración de Nginx no tenga errores
sudo nginx -t
```

```bash
# Explicación: aplica cambios de configuración sin cortar conexiones
sudo systemctl reload nginx
```

```bash
# Explicación: muestra los últimos errores de Nginx
sudo tail -n 50 /var/log/nginx/error.log
```

### 8.1 Página "plataforma no disponible" en el balanceador

> Desde diciembre de 2026 se entra directo al servidor (https://192.168.0.9 o https://tecnoedu.site). El balanceador 192.168.0.10 queda para guardar copias de los respaldos. Las secciones 8.1 y 8.2 sirven si algún día se vuelve a repartir entre varios servidores.

Cuando el equipo de la plataforma está apagado o sin red, el balanceador (192.168.0.10) muestra [`deploy/nginx/caido.html`](deploy/nginx/caido.html) con la animación, en vez del error de Nginx. Es un solo archivo, con la animación y su reproductor adentro: no depende del servidor caído. Cada 15 segundos revisa si la plataforma volvió y, si volvió, se recarga sola.

Si la plataforma abre pero la API no responde, eso lo resuelve la propia aplicación: muestra la misma animación y se recupera sola.

Sin internet en el equipo de la persona, el balanceador no participa. Para que no salga el dinosaurio del navegador, la aplicación instala un *service worker* ([`frontend/public/sw.js`](frontend/public/sw.js)). Ese archivo guarda la misma página del robot ([`frontend/public/sin-conexion.html`](frontend/public/sin-conexion.html)) y la entrega cuando la página no se puede abrir.

- Solo guarda esa página, nunca el resto de la aplicación, así que cada publicación se ve al momento.
- Funciona desde la segunda visita.
- Los navegadores solo lo permiten en **HTTPS** con un certificado de confianza, o en `localhost`. Por `http://192.168.0.10` no se instala y se sigue viendo el dinosaurio.

Si cambia la animación (`frontend/src/assets/error-404.json`), se vuelven a armar las dos páginas en la computadora de desarrollo:

```powershell
# Explicación: arma deploy/nginx/caido.html y frontend/public/sin-conexion.html con la animación y el reproductor adentro
node deploy/scripts/generar-pagina-caida.mjs
```

Si se instala el sitio completo [`deploy/nginx/balanceador.conf`](deploy/nginx/balanceador.conf) (sección 8.2), ese sitio ya trae lo de esta sección y solo falta copiar `caido.html`. Para hacerlo a mano en el sitio anterior, primero se copia el archivo desde la computadora de desarrollo al balanceador. Se cambia `usuario` por la cuenta del balanceador:

```powershell
# Explicación: copia la página a la carpeta temporal del balanceador
scp deploy/nginx/caido.html usuario@192.168.0.10:/tmp/caido.html
```

Después, en el balanceador:

```bash
# Explicación: crea la carpeta de la página y la deja legible para Nginx
sudo mkdir -p /var/www/colegio-caido && sudo mv /tmp/caido.html /var/www/colegio-caido/caido.html && sudo chmod 644 /var/www/colegio-caido/caido.html
```

Luego se agrega esto dentro del bloque `server { … }` del sitio del balanceador, una vez por cada bloque si hay de puerto 80 y de 443:

```nginx
# Explicación: si la plataforma no responde, Nginx entrega la página con la animación en vez de su error 502/503/504.
error_page 502 503 504 /caido.html;

# Explicación: la página solo se usa como respuesta de error (internal) y no se guarda en el navegador.
location = /caido.html {
    root /var/www/colegio-caido;
    internal;
    add_header Cache-Control "no-store" always;
}
```

Dentro del `location / { … }` que tiene `proxy_pass`, también se agrega:

```nginx
# Explicación: si el equipo de la plataforma no contesta en 5 segundos, se da por caído y se muestra la página (sin esto, Nginx espera 60).
proxy_connect_timeout 5s;
```

```bash
# Explicación: revisa la configuración y, si está bien, la aplica sin cortar conexiones
sudo nginx -t && sudo systemctl reload nginx
```

Los errores que manda la propia API (por ejemplo, un 503 cuando la base de datos no responde) no se cambian por esta página, porque no se activa `proxy_intercept_errors`. Esos los muestra la aplicación.

### 8.2 HTTPS en el balanceador

Sin HTTPS, el navegador no permite el *service worker*, y al abrir o recargar la plataforma sin internet sale su propia página de error (el dinosaurio) en vez del robot. El balanceador usa un certificado firmado por la **misma CA propia** del servidor (sección 4): los equipos que ya confían en ella no tienen que instalar nada más.

El servidor anterior (192.168.0.9) no está en la red, así que la CA se crea en el balanceador, en `/etc/colegio/pki`, y su llave nunca sale de ahí. Todo lo hace [`deploy/scripts/preparar-https-balanceador.sh`](deploy/scripts/preparar-https-balanceador.sh):

- crea la CA (solo si no existe) y el certificado para la IP;
- instala el certificado, `/ca.crt` y la página del robot;
- guarda el sitio actual y pone [`deploy/nginx/balanceador.conf`](deploy/nginx/balanceador.conf);
- revisa la configuración con `nginx -t` y recarga Nginx. Si hay error, regresa solo al sitio anterior;
- abre el puerto 443.

Se puede volver a correr sin romper nada: la CA y el certificado que ya existen se respetan.

En la computadora de desarrollo, desde la carpeta del proyecto:

```powershell
# Explicación: copia al balanceador el script, el sitio de Nginx y la página del robot
scp deploy/scripts/preparar-https-balanceador.sh deploy/nginx/balanceador.conf deploy/nginx/caido.html tecnoedu@192.168.0.10:/tmp/
```

```powershell
# Explicación: entra al balanceador
ssh tecnoedu@192.168.0.10
```

En el balanceador (pide la contraseña de sudo):

```bash
# Explicación: quita los finales de línea de Windows y prepara el HTTPS para 192.168.0.10
sed -i 's/\r$//' /tmp/preparar-https-balanceador.sh && sudo bash /tmp/preparar-https-balanceador.sh 192.168.0.10
```

Al final debe decir **"Listo: https://192.168.0.10"**. Después se instala la CA en cada equipo y celular desde **http://192.168.0.10/ca.crt**, con los pasos de la sección 4, y se prueba: `https://192.168.0.10` debe abrir con el candado normal. Para probar el robot sin red, se entra una vez por HTTPS, se desconecta el Wi-Fi y se recarga.

Si más adelante vuelve un servidor de la plataforma, su certificado se puede firmar con esta misma CA, así los equipos no tienen que instalar otra. Con la mudanza de la sección 10.5, `preparar-servidor.sh` usa esta misma CA para el certificado del servidor.



### 8.3 Acceso por internet con Cloudflare Tunnel

Para entrar desde cualquier lugar, con el candado normal y sin instalar la CA, la plataforma se publica con un dominio propio a través de **Cloudflare Tunnel**. El programa `cloudflared` corre en el servidor y abre una conexión de salida hacia Cloudflare. No se abre ningún puerto en el firewall de la empresa ni hace falta IP pública. Cloudflare pone el certificado reconocido.

```
 Persona en internet ──HTTPS──▶ Cloudflare ──túnel──▶ cloudflared (en el servidor) ──▶ Nginx 127.0.0.1:443 ──▶ API y página
 Persona en la red local ──HTTPS──────────────────────────────────────────────────▶ Nginx 192.168.0.9:443
```

Requisitos: el servidor ya puesto al día (sección 10.5) y un dominio en Cloudflare. Lo más simple es comprarlo en el mismo Cloudflare (*Domain Registration*), así ya queda con sus DNS. En los pasos se usa `tecnoedu.site`; se cambia por el real.

**1. Crear el túnel**, en el panel de Cloudflare:

1. Zero Trust → Networks → Tunnels → **Create a tunnel**. Los nombres del menú pueden cambiar un poco.
2. Tipo **Cloudflared**, nombre `colegio`.
3. En sistema elige **Debian** / 64-bit. Cloudflare muestra los comandos para instalar `cloudflared` y conectarlo. El último lleva un **token: es secreto**, no se comparte ni se guarda en Git.
4. Esos comandos se pegan en el servidor, por SSH. Al terminar, el panel muestra el conector como **Healthy**.

**2. Publicar la dirección**, en el mismo túnel, pestaña *Public Hostname* → *Add a public hostname*:

| Campo | Valor |
|---|---|
| Subdomain | (vacío: la plataforma queda en `tecnoedu.site` directo) |
| Domain | `tecnoedu.site` |
| Service | Type **HTTPS**, URL `localhost:443` |
| Additional application settings → TLS | **No TLS Verify** activado: el certificado del servidor es de la CA propia y para la IP; la conexión no sale del equipo |

**3. Que la API acepte el dominio.** En la computadora de desarrollo:

```powershell
# Explicación: vuelve a correr la preparación con el dominio; solo agrega https://tecnoedu.site a CORS_ORIGINS y reinicia la API (lo demás ya existe y se respeta)
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "cd ~/deploy && sudo bash scripts/preparar-servidor.sh 192.168.0.5 tecnoedu.site"
```

**4. Probar** desde un celular con los datos móviles (sin el Wi-Fi de la empresa): `https://tecnoedu.site` debe abrir con el candado normal y dejar iniciar sesión.

Detalles:
- **La IP real de cada persona.** Las visitas por el túnel llegan a Nginx desde el propio equipo. [`colegio.conf`](deploy/nginx/colegio.conf) toma la IP real de la cabecera `CF-Connecting-IP`, solo si la conexión viene de `127.0.0.1`. Así los límites de intentos de inicio de sesión son por persona y no para todos a la vez.
- **Tamaño de las subidas.** El plan gratis de Cloudflare acepta hasta **100 MB por envío**.
- **Si el servidor se apaga.** Por internet se ve un error de Cloudflare. Quien ya entró antes con ese navegador ve el robot sin conexión (service worker).
- **El túnel es un servicio** que arranca solo con el equipo:

```bash
# Explicación: muestra si el túnel está conectado y sus últimos mensajes
sudo systemctl status cloudflared --no-pager && sudo journalctl -u cloudflared -n 30 --no-pager
```

---

## 9. Respaldos

- Todos los días a las **02:30 de Guatemala** (08:30 UTC) el temporizador `colegio-respaldo.timer` ejecuta `/usr/local/sbin/colegio-respaldo`.
- Guarda en `/var/backups/colegio/`:
  - `colegio_saas-AAAAMMDD-HHMM.sql.gz`: la base completa, copiada sin detener la plataforma.
  - `uploads-AAAAMMDD-HHMM.tar.gz`: los archivos subidos.
- En el servidor se conservan **3 días**, para no llenar el SSD; los más viejos se borran solos.
- Cada noche, a las **03:30**, el equipo de respaldos (192.168.0.9) se lleva una copia y la guarda **30 días** (sección 9.3).
- Solo los pueden leer root y el usuario `colegio-copia`, que es con el que el balanceador se los lleva.
- Si el servidor estaba apagado a esa hora, el respaldo corre al encender.
- Los del servidor protegen contra errores (borrar algo por equivocación). La copia del balanceador protege además contra que se dañe el disco del servidor. Para una copia fuera del edificio, ver la sección 9.2.

```bash
# Explicación: hace un respaldo ahora mismo
sudo colegio-respaldo
```

```bash
# Explicación: lista los respaldos guardados
sudo ls -lh /var/backups/colegio
```

```bash
# Explicación: muestra cuándo toca el próximo respaldo y cuándo fue el último
systemctl list-timers colegio-respaldo.timer
```

### 9.1 Restaurar un respaldo

```bash
# Explicación: detiene la API para que nadie escriba mientras se restaura
sudo systemctl stop colegio-api
```

```bash
# Explicación: carga en la base el respaldo elegido (cambia la fecha del nombre)
gunzip -c /var/backups/colegio/colegio_saas-AAAAMMDD-HHMM.sql.gz | sudo mysql colegio_saas
```

```bash
# Explicación: reemplaza los archivos subidos por los del respaldo y les devuelve su dueño
sudo rm -rf /srv/colegio/uploads && sudo tar -xzf /var/backups/colegio/uploads-AAAAMMDD-HHMM.tar.gz -C /srv/colegio && sudo chown -R colegio:colegio /srv/colegio/uploads
```

```bash
# Explicación: vuelve a encender la API
sudo systemctl start colegio-api
```

### 9.2 Copiar los respaldos a la computadora

```powershell
# Explicación: en el servidor, junta todos los respaldos en un solo archivo temporal que edu pueda descargar
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "sudo tar -cf /tmp/respaldos-colegio.tar -C /var/backups colegio && sudo chown edu /tmp/respaldos-colegio.tar"
```

```powershell
# Explicación: lo descarga al escritorio de esta computadora
scp -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5:/tmp/respaldos-colegio.tar "$env:USERPROFILE\Desktop\"
```

```powershell
# Explicación: borra la copia temporal del servidor
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "rm -f /tmp/respaldos-colegio.tar"
```

El archivo `respaldos-colegio.tar` trae datos personales: guárdalo en un lugar seguro.

### 9.3 Copia nocturna al equipo de respaldos (192.168.0.9)

Desde el 14 de diciembre de 2026, el equipo **192.168.0.9** (el servidor anterior, reinstalado con el usuario `edu`) guarda las copias de los respaldos de la plataforma. Antes lo hacía el balanceador 192.168.0.10. En esta sección, "el equipo de respaldos" es la .9. Cada noche **trae** los respaldos del servidor. El servidor no puede entrar al equipo de respaldos ni borrar sus copias: si alguien tomara el control del servidor, las copias de la .9 seguirían a salvo.

- En el equipo de respaldos, el usuario del sistema `colegio-respaldos` tiene una llave SSH propia, en `/var/lib/colegio-respaldos/.ssh`. La parte privada no sale de ese equipo.
- En el servidor, esa llave está autorizada para el usuario `colegio-copia`. Solo sirve desde la IP 192.168.0.9 y **solo para leer** `/var/backups/colegio` con rsync (`rrsync -ro`): no abre consola ni puede escribir o borrar.
- El temporizador `colegio-copia-respaldos.timer` del equipo de respaldos corre a las 03:30 de Guatemala (09:30 UTC). Trae solo lo nuevo a `/srv/respaldos-colegio` y borra lo que tenga más de 30 días.

Archivos: [`preparar-copia-respaldos.sh`](deploy/scripts/preparar-copia-respaldos.sh) y [`copiar-respaldos.sh`](deploy/scripts/copiar-respaldos.sh) van en el equipo de respaldos; [`autorizar-copia-respaldos.sh`](deploy/scripts/autorizar-copia-respaldos.sh), en el servidor.

**Ponerlo en marcha (una vez).** Todo desde PowerShell en la computadora de desarrollo, en la carpeta del proyecto. Los pasos 1 a 4 se hacen el mismo día, para que la primera copia se lleve también los respaldos de antes.

**0. En la .9**: autorizar la llave de esta computadora (pide la contraseña de `edu` una vez) y fijar la IP (sección 5; pide la contraseña de sudo):

```powershell
# Explicación: agrega la llave pública a ~/.ssh/authorized_keys del usuario edu de la .9
Get-Content "$env:USERPROFILE\.ssh\colegio_server_ed25519.pub" | ssh edu@192.168.0.9 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

**1. En la .9**: copiar `deploy`, fijar la IP y preparar la copia. Pide la contraseña de sudo:

```powershell
# Explicación: borra una copia anterior de deploy en la .9, si la hubiera
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.9 "rm -rf ~/deploy"
```

```powershell
# Explicación: copia la carpeta deploy a la .9
scp -r -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" deploy edu@192.168.0.9:~/
```

```powershell
# Explicación: deja fija la IP de la .9 e instala la copia nocturna; al final muestra una línea que empieza con ssh-ed25519 (la llave pública)
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.9 "cd ~/deploy && sudo bash scripts/fijar-ip.sh 192.168.0.9 && sudo bash scripts/preparar-copia-respaldos.sh 192.168.0.5"
```

**2. En el servidor**: copiar `deploy` y volver a correr la preparación. Crea el usuario `colegio-copia`, instala rsync y el nuevo respaldo de 3 días, y reinicia la API (unos segundos sin servicio):

```powershell
# Explicación: borra la copia anterior de deploy en el servidor
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "rm -rf ~/deploy"
```

```powershell
# Explicación: copia la carpeta deploy al servidor
scp -r -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" deploy edu@192.168.0.5:~/
```

```powershell
# Explicación: pone al día el servidor (respeta base, contraseñas, certificados y dominio)
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "cd ~/deploy && sudo bash scripts/preparar-servidor.sh 192.168.0.5 tecnoedu.site"
```

**3. En el servidor**: autorizar la llave de la .9. Se pega la línea completa del paso 1 en lugar de `LLAVE`, entre las comillas simples:

```powershell
# Explicación: autoriza la llave de la .9 solo para leer los respaldos, y solo desde 192.168.0.9
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "cd ~/deploy && sudo bash scripts/autorizar-copia-respaldos.sh 'LLAVE' 192.168.0.9"
```

**4. En la .9**: hacer la primera copia ahora y ver el resultado:

```powershell
# Explicación: corre la copia ahora mismo y muestra sus últimos mensajes
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.9 "sudo systemctl start colegio-copia-respaldos; sudo journalctl -u colegio-copia-respaldos -n 5 --no-pager"
```

Debe terminar con **"Copia lista en /srv/respaldos-colegio: …"**.

**Revisarla después**, en la .9:

```bash
# Explicación: muestra cuándo toca la próxima copia y cuándo fue la última
systemctl list-timers colegio-copia-respaldos.timer
```

```bash
# Explicación: lista las copias guardadas en la .9
sudo ls -lh /srv/respaldos-colegio
```

Para restaurar desde una copia de la .9, se sube el archivo al servidor y se siguen los pasos de la sección 9.1.

---

## 10. Instalar desde cero y publicar versiones

### 10.1 Preparar un servidor nuevo (una sola vez)
Requisitos: Ubuntu 26.04 recién instalado, con SSH y el usuario `edu`, y la llave autorizada (sección 3).

```powershell
# Explicación: copia la carpeta deploy del proyecto a la carpeta personal de edu en el servidor (queda en ~/deploy)
scp -r -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" deploy edu@192.168.0.5:~/
```

```powershell
# Explicación: corre la preparación en el servidor (paquetes, usuario colegio, carpetas, base y usuario de MySQL, secretos, CA y certificado, Nginx, servicios, respaldo y firewall); pide la contraseña de sudo
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "cd ~/deploy && sudo bash scripts/preparar-servidor.sh 192.168.0.5"
```

El script [`preparar-servidor.sh`](deploy/scripts/preparar-servidor.sh) se puede volver a correr sin dañar nada: respeta la base, las contraseñas y los certificados que ya existan.

### 10.2 Publicar una versión nueva
Publica **el último commit** (los cambios sin commit no se incluyen; el script avisa si hay). Se corre en Windows, desde la carpeta del proyecto:

```powershell
# Explicación: empaqueta backend y frontend del último commit, los sube, instala dependencias, compila la página en el servidor, cambia de versión y reinicia la API
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\publicar.ps1
```

Qué hace en el servidor ([`instalar-version.sh`](deploy/scripts/instalar-version.sh)):
1. Descomprime la versión en `/srv/colegio/releases/<commit>`.
2. Instala las dependencias de la API (`npm ci --omit=dev`).
3. Compila la página (`npm run build`) y borra lo que solo servía para compilar.
4. Cambia el enlace `current` a la versión nueva, reinicia la API y recarga Nginx.
5. Espera a que la API responda. Si no responde, muestra el registro.
6. Guarda las 5 últimas versiones.

Si la nueva versión trae una migración de base de datos, aplícala antes de publicar (sección 6).

### 10.3 Volver a la versión anterior

```bash
# Explicación: lista las versiones guardadas, de la más nueva a la más vieja
ls -1t /srv/colegio/releases
```

```bash
# Explicación: apunta current a la versión elegida (cambia <commit>) y reinicia la API
sudo ln -sfn /srv/colegio/releases/<commit> /srv/colegio/current && sudo systemctl restart colegio-api
```

### 10.4 Migrar datos desde la computadora de desarrollo
Se usó una vez, el 1 de diciembre de 2026, para llevar la base y los archivos de la computadora al servidor. **Reemplaza** los datos del servidor (antes hace un respaldo automático). Usa varios comandos con `sudo`, así que hoy necesitaría un permiso temporal como el de la instalación:

```powershell
# Explicación: exporta la base local (MySQL en el puerto 3399) y los archivos subidos, los sube y los importa en el servidor
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\migrar-datos.ps1
```


### 10.5 Regreso del servidor SSD a 192.168.0.9 (diciembre de 2026)

En diciembre de 2026 el servidor se desconectó un momento y el router le dio otra IP (.11), así que la plataforma dejó de abrir en 192.168.0.9. Mientras tanto se trabajó en la computadora de desarrollo a través del balanceador 192.168.0.10. Se reservó la IP en el router (sección 5) y se vuelve a poner el servidor al día, con los datos de la computadora de desarrollo.

Se hace todo seguido, desde la computadora de desarrollo, en la carpeta del proyecto y con la plataforma local encendida. La llave SSH ya está autorizada en el servidor.

**1. Copiar la carpeta `deploy`:**

```powershell
# Explicación: borra la copia anterior de deploy en el servidor
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9 "rm -rf ~/deploy"
```

```powershell
# Explicación: copia la carpeta deploy del proyecto al servidor (queda en ~/deploy)
scp -r -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" deploy tecnoedu@192.168.0.9:~/
```

**2. Poner al día la configuración.** Agrega `tecnoedu.site` a las direcciones permitidas y deja Nginx listo para el túnel. Respeta la base, las contraseñas y los certificados. Pide la contraseña de sudo:

```powershell
# Explicación: vuelve a correr la preparación con la IP y el dominio
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9 "cd ~/deploy && sudo bash scripts/preparar-servidor.sh 192.168.0.9 tecnoedu.site"
```

**3. Publicar la versión actual** (el último commit en Git):

```powershell
# Explicación: compila e instala la versión en el servidor
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\publicar.ps1
```

**4. Copiar los datos** de la computadora de desarrollo (base y archivos subidos). Antes respalda lo que hay en el servidor. Pide la contraseña de sudo:

```powershell
# Explicación: exporta la base local y los archivos subidos y los importa en el servidor
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\migrar-datos.ps1
```

**5. Probar** que la API responda:

```powershell
# Explicación: pide al servidor el estado de la API por HTTP dentro del mismo servidor (no hace falta confiar en la CA)
ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9 "curl -s http://127.0.0.1:4000/api/v1/ready"
```

Debe responder `{"status":"ready"}`. Después se sigue con el túnel (sección 8.3).

### 10.6 Cambio al servidor de 1 TB en 192.168.0.5 (diciembre de 2026)

La plataforma pasa del HP Compaq (`tecnoedu@192.168.0.9`, SSD de 240 GB) al equipo `edu@192.168.0.5`, con disco de 1 TB. Los datos salen del respaldo del servidor .9, así que se llevan tal como están en producción. Todo se corre desde la computadora de desarrollo, en la carpeta del proyecto y dentro de la red del colegio.

**1. Llave SSH en el servidor nuevo.** Pide la contraseña de `edu` una sola vez:

```powershell
# Explicación: agrega la llave pública a ~/.ssh/authorized_keys del usuario edu
Get-Content "$env:USERPROFILE\.ssh\colegio_server_ed25519.pub" | ssh edu@192.168.0.5 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

**2. Copiar `deploy` y fijar la IP** (sección 5). Pide la contraseña de sudo:

```powershell
# Explicación: copia la carpeta deploy del proyecto al servidor nuevo (queda en ~/deploy)
scp -r -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" deploy edu@192.168.0.5:~/
```

```powershell
# Explicación: deja fija la IP 192.168.0.5 en Ubuntu y muestra la MAC
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "cd ~/deploy && sudo bash scripts/fijar-ip.sh 192.168.0.5"
```

Con la MAC que muestra, se reserva la 192.168.0.5 en el router (sección 5).

**3. Preparar el servidor** con la IP y el dominio. Pide la contraseña de sudo:

```powershell
# Explicación: instala paquetes, base, secretos, CA y certificado, Nginx, servicios, respaldo y firewall
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "cd ~/deploy && sudo bash scripts/preparar-servidor.sh 192.168.0.5 tecnoedu.site"
```

**4. Publicar la versión actual** en el servidor nuevo:

```powershell
# Explicación: compila e instala el último commit en 192.168.0.5
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\publicar.ps1 -Servidor edu@192.168.0.5
```

**5. Llevar los datos.** Desde aquí la plataforma deja de estar disponible unos minutos. En el servidor viejo se detiene la API y se hace un respaldo; ese respaldo pasa por esta computadora al servidor nuevo. Pide la contraseña de sudo de cada servidor:

```powershell
# Explicación: en el servidor viejo detiene la API (nadie escribe más), respalda y deja el último respaldo en /tmp para descargarlo
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9 "sudo systemctl stop colegio-api && sudo colegio-respaldo && d=/var/backups/colegio && b=`$(sudo ls -1t `$d | grep '^colegio_saas-' | head -1) && u=`$(sudo ls -1t `$d | grep '^uploads-' | head -1) && sudo cp `$d/`$b /tmp/base.sql.gz && sudo cp `$d/`$u /tmp/uploads.tar.gz && sudo chown tecnoedu /tmp/base.sql.gz /tmp/uploads.tar.gz"
```

```powershell
# Explicación: trae el respaldo a esta computadora, lo sube al servidor nuevo y lo borra de /tmp del viejo
scp -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9:/tmp/base.sql.gz tecnoedu@192.168.0.9:/tmp/uploads.tar.gz "$env:TEMP"; scp -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" "$env:TEMP\base.sql.gz" "$env:TEMP\uploads.tar.gz" edu@192.168.0.5:/tmp/; ssh -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9 "rm -f /tmp/base.sql.gz /tmp/uploads.tar.gz"
```

```powershell
# Explicación: en el servidor nuevo carga la base y los archivos, les devuelve su dueño, enciende la API y borra las copias temporales
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" edu@192.168.0.5 "sudo systemctl stop colegio-api; gunzip -c /tmp/base.sql.gz | sudo mysql --default-character-set=utf8mb4 colegio_saas && sudo rm -rf /srv/colegio/uploads && sudo tar -xzf /tmp/uploads.tar.gz -C /srv/colegio && sudo chown -R colegio:colegio /srv/colegio/uploads && sudo chmod 750 /srv/colegio/uploads && sudo systemctl start colegio-api && rm -f /tmp/base.sql.gz /tmp/uploads.tar.gz && sleep 3 && curl -s http://127.0.0.1:4000/api/v1/ready"
```

Debe terminar con `{"status":"ready"}`. Después se borran las copias de esta computadora:

```powershell
# Explicación: borra el respaldo descargado (trae datos personales)
Remove-Item "$env:TEMP\base.sql.gz", "$env:TEMP\uploads.tar.gz"
```

**6. Mover el túnel de Cloudflare.** Primero se apaga en el servidor viejo; si los dos quedaran conectados, Cloudflare repartiría las visitas entre ambos:

```powershell
# Explicación: apaga el túnel del servidor viejo y evita que vuelva a encenderse al reiniciar
ssh -t -i "$env:USERPROFILE\.ssh\colegio_server_ed25519" tecnoedu@192.168.0.9 "sudo systemctl disable --now cloudflared"
```

En el panel de Cloudflare: Zero Trust → Networks → Tunnels → `colegio` → **Configure**. Ahí aparece el comando para instalar el conector en Debian, con el token del mismo túnel. Se pega en el servidor nuevo (`ssh edu@192.168.0.5`). El token es secreto: no se comparte ni se guarda en Git. Las direcciones publicadas (`tecnoedu.site` y `ssh.tecnoedu.site`) no cambian, porque son del túnel y no del equipo. En el panel, el conector viejo debe quedar caído y el nuevo como **Healthy**.

**7. Entrar desde fuera** con el usuario nuevo: en `~/.ssh/config` de esta computadora, el bloque `Host colegio-remoto` cambia `User tecnoedu` por `User edu`.

**8. Probar:**
- `https://tecnoedu.site` desde un celular con datos móviles: debe abrir e iniciar sesión. Todos vuelven a iniciar sesión una vez, porque la clave de las sesiones es nueva.
- `https://192.168.0.5` dentro de la red: el servidor nuevo tiene **su propia CA**, así que en los equipos que usaban la de la .9 hay que instalar la nueva desde `http://192.168.0.5/ca.crt` (sección 4).

**Después:**
- La .9 pasa a ser el equipo de respaldos: guarda la copia nocturna de la .5 (sección 9.3).

---

## 11. Pendientes de seguridad

- [ ] **Cambiar la contraseña** del usuario `tecnoedu` (se compartió por chat durante la instalación):
  ```bash
  # Explicación: cambia la contraseña del usuario con el que estás conectado
  passwd
  ```
- [x] Quitar el sudo amplio de la instalación: reemplazado por el permiso limitado a publicar versiones (sección 3).
- [x] **Reservar la IP** `192.168.0.9` en el router (diciembre de 2026, sección 5).
- [ ] **Cambiar la contraseña de administración del router**: tiene la de fábrica.
- [x] Copia diaria de los respaldos fuera del servidor: al balanceador (sección 9.3).
- [ ] Una copia fuera del edificio de vez en cuando (sección 9.2).

---

## 12. Entorno del servidor

- Paquetes de Ubuntu: `nodejs` 22.22, `npm` 9.2, `mysql-server` 8.4.13, `nginx` 1.28.3, `ufw` 0.36, `openssl` 3.5, `rsync`.
- Un repositorio externo: el de Cloudflare (`pkg.cloudflare.com`), solo para `cloudflared` (el túnel, sección 8.3). Se actualiza con el resto de paquetes.
- No se cambiaron parámetros del kernel ni la zona horaria (UTC).
- Las actualizaciones de seguridad de Ubuntu las instala `unattended-upgrades`, que viene activo por defecto.

```bash
# Explicación: instala las actualizaciones pendientes de Ubuntu (después conviene revisar que la plataforma abra)
sudo apt update && sudo apt upgrade
```

### 12.1 Usar todo el disco

Al instalar Ubuntu, el instalador solo usó **100 GB** de cada disco. El resto queda libre dentro del mismo disco (LVM) y se puede sumar **en caliente**, sin reiniciar ni borrar nada:

| Equipo | Disco | Antes | Después (aprox.) |
|---|---|---|---|
| Servidor 192.168.0.9 | SSD de 240 GB | 98 GB | ~217 GB |
| Balanceador 192.168.0.10 | Disco de 1 TB | 98 GB | ~915 GB |

En cada equipo, por SSH:

```bash
# Explicación: muestra el espacio libre que queda sin usar en el disco (columna VFree)
sudo vgs
```

```bash
# Explicación: agrega todo ese espacio libre a la partición principal y agranda el sistema de archivos al mismo tiempo (-r)
sudo lvextend -r -l +100%FREE /dev/ubuntu-vg/ubuntu-lv
```

```bash
# Explicación: confirma el nuevo tamaño (columna Size)
df -h /
```

Si `vgs` muestra `VFree` en 0, ya está todo en uso y no hay nada que hacer.

---

## 13. Si algo no funciona

| Síntoma | Qué revisar |
|---|---|
| El navegador dice "La conexión no es privada" | Falta instalar la CA en ese equipo (sección 4), o se entró con otra dirección distinta de `https://192.168.0.9` (por `https://tecnoedu.site` no hace falta la CA) |
| La página abre pero no deja iniciar sesión | `systemctl status colegio-api` y `journalctl -u colegio-api -n 50` |
| "502 Bad Gateway" | La API está detenida: `sudo systemctl restart colegio-api` y revisar su registro |
| No abre nada desde otros equipos | Que la IP siga siendo `192.168.0.9` (`ip -4 -br addr`) y `sudo ufw status` |
| Falla la subida de archivos grandes | Límite de 110 MB en Nginx (`client_max_body_size`) y de 20 MB por archivo en la API |
| El disco se llena | `df -h /` y `sudo du -sh /var/backups/colegio /srv/colegio/uploads` |
