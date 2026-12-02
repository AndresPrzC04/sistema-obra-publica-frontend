# sistema-obra-publica-frontend

Aplicación frontend (React + TypeScript + Vite) del **Sistema Administrador de Obras Públicas**, ubicada en `./obra-publica-frontend/`.

## Arranque en red local (3 servicios)

1. **Simulador SAT (servicio independiente en `../sat_mock_api`):**
   ```bash
   uvicorn main:app --host 127.0.0.1 --port 8002
   ```
2. **Backend principal `Obras_API` (`ADS_Api_Back`):**
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
3. **Frontend React (`./obra-publica-frontend`):** configura `VITE_API_URL=http://<IP_LOCAL>:8000/api/v1` en `.env` y ejecuta:
   ```bash
   cd obra-publica-frontend
   npm run dev -- --host
   ```

## Respaldo diario y recuperación (`RNF-DIS-01`, `RNF-DIS-02`)

- **Respaldo diario (`RPO ≤ 24 h`, `RTO ≤ 4 h`):** ejecuta en `ADS_Api_Back` el script `.\scripts\backup_db.ps1` (Windows) o `./scripts/backup_db.sh` (Linux/macOS) y sigue el comando de restauración (`pg_restore` / `psql`) impreso al finalizar.
- **Recuperación ante reinicio de FastAPI (`RNF-DIS-02`):** reinicia ambos servicios `uvicorn` (puertos `8002` y `8000`) y valida `GET http://<IP_LOCAL>:8000/`.

Consulta [obra-publica-frontend/README.md](./obra-publica-frontend/README.md) para más detalles.
