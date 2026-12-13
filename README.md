# DragonGymApp

Aplicación web progresiva (PWA) personal y offline-first para monitorizar entrenamientos de gimnasio desde el móvil.

## Funcionalidades
- **Rutinas personalizables con Variantes:** crea, edita, duplica y reordena tus rutinas (*Pecho y Tríceps*, *Espalda y Bíceps*, *Pierna y Hombro*, etc.) y añade **ejercicios alternativos (variantes)** a cada hueco para cambiar al instante si una máquina está ocupada sin romper tu rutina habitual.
- **Tags con histórico separado:** crea tags como *Gym habitual*, *Pueblo*, *Viaje* o *Casa*. Cada tag guarda de forma totalmente independiente sus pesos anteriores, notas de máquina/banco, récords personales (PR) y gráficas de evolución.
- **Biblioteca de +65 ejercicios en español** organizados por grupo muscular + creación de ejercicios personalizados.
- **Registro rápido de series y modo Unilateral (`U`):** peso (incluyendo asistidos negativos y decimales finos), repeticiones, modo **unilateral** configurable en la edición de cada ejercicio (marca `U` y campos separados de repeticiones para **Izquierda** y **Derecha**), tipo de serie (`Normal`, `W`, `D`, `F`), referencia de marca anterior y detección automática de **PR**.
- **Anotaciones por ejercicio y por sesión:** notas persistentes (asiento, agarre, sensaciones) y opción de actualizar la plantilla al terminar el entreno.
- **Temporizador de descanso modificable:** se activa automáticamente al marcar cada serie, configurable en segundos por ejercicio, con ajustes rápidos (`-15s`, `+15s`, `Saltar`), aviso sonoro y vibración. Preciso incluso con la pantalla apagada.
- **Historial y progreso:** desglose de entrenos pasados, gráfica de evolución (1RM estimado, peso máximo y volumen), reparto por grupo muscular y **calculadora de discos**.
- **100% privado y offline:** los datos viven en tu móvil (`localStorage`) con copia de seguridad exportable/importable en JSON e **importador directo de CSV de Strong / Hevy** (histórico completo + detección automática de rutinas recientes).

## Instalar en el móvil (PWA)
Abre la URL publicada en **GitHub Pages** desde tu móvil:
- **Android (Chrome):** Menú `⋮` → *Añadir a pantalla de inicio* / *Instalar aplicación*.
- **iPhone (Safari):** Botón *Compartir* → *Añadir a pantalla de inicio*.
