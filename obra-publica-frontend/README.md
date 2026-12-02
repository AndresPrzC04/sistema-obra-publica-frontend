# Sistema Administrador de Obras Públicas — Frontend (React + TypeScript + Vite)

Interfaz web del **Sistema Administrador de Obras Públicas**, conectada al backend FastAPI (`Obras_API`) y al microservicio simulador de firma electrónica SAT (`sat_mock_api`).

---

## 1. Requisitos previos

- Node.js 18+ y npm
- Backend `Obras_API` y `sat_mock_api` configurados (ver `ADS_Api_Back/README.md`)

---

## 2. Configuración de entorno

Copia `.env.example` a `.env` dentro de `obra-publica-frontend/`:

- **En la misma computadora:**
  ```env
  VITE_API_URL=http://127.0.0.1:8000/api/v1
  ```
- **En red local (LAN) para acceso desde otros equipos:**
  ```env
  VITE_API_URL=http://<IP_LOCAL>:8000/api/v1
  ```
  *(Reemplaza `<IP_LOCAL>` por la dirección IPv4 del equipo servidor en la LAN, p. ej. `192.168.1.50`.)*

---

## 3. Arranque de los 3 servicios en red local (LAN)

1. **Simulador de firma SAT (servicio independiente en `../sat_mock_api`, puerto `8002`):**
   ```bash
   uvicorn main:app --host 127.0.0.1 --port 8002
   ```

2. **Backend principal `Obras_API` (`ADS_Api_Back`, puerto `8000`):**
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

3. **Frontend React (`obra-publica-frontend`, puerto `5173`):**
   ```bash
   npm install
   npm run dev -- --host
   ```

Los demás equipos de la red local podrán abrir `http://<IP_LOCAL>:5173`. El backend autoriza automáticamente orígenes LAN en el puerto `:5173` (`localhost`, `127.0.0.1`, `192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) manteniendo credenciales habilitadas sin usar `*`.

---

## 4. Compilación de producción

```bash
npm run build
npm run preview -- --host
```

---

## 5. Respaldo diario y recuperación (`RNF-DIS-01`, `RNF-DIS-02`)

- **Respaldo diario de PostgreSQL (`RPO ≤ 24 h`, `RTO ≤ 4 h`):** desde el repositorio del backend (`ADS_Api_Back`), ejecuta diariamente `./scripts/backup_db.ps1` (Windows) o `./scripts/backup_db.sh` (Linux/macOS). Los respaldos se almacenan en `ADS_Api_Back/backups/` junto con el comando exacto de restauración (`pg_restore` / `psql`). Respalda también `ADS_Api_Back/uploads/`.
- **Recuperación ante reinicio de FastAPI (`RNF-DIS-02`):** reinicia `sat_mock_api` (puerto `8002`) y `Obras_API` (puerto `8000`). Al reconectar el navegador, las sesiones válidas y los datos persistidos en PostgreSQL continúan operando sin pérdida de estado.
