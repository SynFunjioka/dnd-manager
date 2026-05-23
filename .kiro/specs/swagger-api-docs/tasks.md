# Implementation Plan: swagger-api-docs

## Overview

Integrar Swagger/OpenAPI en el template NestJS. La implementación consiste en: instalar `@nestjs/swagger`, implementar `setupSwagger` en `src/docs/swagger.ts`, habilitar Swagger condicionalmente en `main.ts`, añadir decoradores al `HealthController`, configurar el hook de Kiro, y actualizar la documentación del proyecto.

## Tasks

- [x] 1. Instalar `@nestjs/swagger` como dependencia de producción
  - Ejecutar `npm install @nestjs/swagger` para añadirla a `dependencies` en `package.json`
  - Verificar que aparece en `dependencies` (no en `devDependencies`)
  - _Requirements: 1.1_

- [x] 2. Implementar `setupSwagger` en `src/docs/swagger.ts`
  - Reemplazar el scaffold vacío con la función `setupSwagger(app: INestApplication): void`
  - Usar `DocumentBuilder` para construir el documento con título `'NestJS Template API'`, descripción `'API documentation for the NestJS Docker Template'` y versión `'1.0'` hardcodeados como defaults
  - Llamar a `SwaggerModule.createDocument` y `SwaggerModule.setup('docs', app, document)`
  - Exportar únicamente la función `setupSwagger` (eliminar el `export {}` del scaffold)
  - _Requirements: 1.2, 1.3, 1.4_

  - [ ]* 2.1 Escribir tests unitarios para `setupSwagger` en `src/docs/swagger.spec.ts`
    - Mockear `SwaggerModule` con `jest.mock('@nestjs/swagger')`
    - Verificar que `SwaggerModule.setup` es llamado con la ruta `'docs'`
    - Verificar que `SwaggerModule.createDocument` es llamado
    - Verificar que `DocumentBuilder` encadena `.setTitle`, `.setDescription`, `.setVersion` con los valores hardcodeados
    - _Requirements: 1.2, 1.3, 1.4_

- [x] 3. Integrar `setupSwagger` en `main.ts`
  - Importar `setupSwagger` desde `'./docs/swagger'`
  - Añadir el guard condicional después de obtener `configService`: `if (configService.get<string>('NODE_ENV', 'production') === 'development') { setupSwagger(app); }`
  - El default `'production'` garantiza que Swagger queda deshabilitado si `NODE_ENV` no está definida
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 4. Añadir decoradores Swagger al `HealthController`
  - Importar `ApiTags` y `ApiOkResponse` desde `@nestjs/swagger`
  - Aplicar `@ApiTags('Health')` a la clase `HealthController`
  - Aplicar `@ApiOkResponse({ description: 'Application is healthy', schema: { example: { status: 'ok' } } })` al método `check`
  - _Requirements: 4.2, 4.3, 5.1, 5.3_

  - [ ]* 4.1 Escribir tests unitarios para los decoradores en `src/modules/health/health.controller.spec.ts`
    - Verificar con `Reflect.getMetadata` que `HealthController` tiene la metadata de `@ApiTags('Health')`
    - Verificar que el método `check` tiene metadata de `@ApiOkResponse` con status 200
    - _Requirements: 4.3, 5.3_

- [x] 5. Checkpoint — Verificar que todos los tests unitarios pasan
  - Ejecutar `npm run test` y confirmar que no hay fallos
  - Preguntar al usuario si hay dudas antes de continuar

- [x] 6. Añadir tests E2E para los endpoints de Swagger en `test/app.e2e-spec.ts`
  - Añadir un nuevo bloque `describe('Swagger (e2e)')` al archivo existente
  - Configurar el módulo de test con `NODE_ENV=development` (usando `process.env.NODE_ENV = 'development'` en el `beforeAll` o via `test/setup-env.ts`)
  - Añadir test: `GET /docs` retorna 200 cuando `NODE_ENV=development`
  - Añadir test: `GET /docs-json` retorna 200 y `Content-Type: application/json` cuando `NODE_ENV=development`
  - _Requirements: 1.3, 1.4, 2.1_

- [x] 7. Configurar el hook de Kiro en `.kiro/hooks/swagger-docs-reminder.json`
  - Crear el archivo `.kiro/hooks/swagger-docs-reminder.json` con la configuración del hook
  - El hook debe activarse en evento `fileEdited` con patrones `src/**/*.controller.ts,src/**/*.dto.ts`
  - Tipo `askAgent` con prompt que instruya al agente a revisar si `@ApiTags`, `@ApiResponse` y `@ApiProperty` están presentes y actualizados en el archivo modificado
  - El hook es no bloqueante (revisión sugerida, no obligatoria)
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 8. Actualizar `README.md` y `.env.example`
  - En `README.md`, tabla de variables de entorno: actualizar la descripción de `NODE_ENV` para mencionar que en `development` se habilita la documentación en `/docs`
  - En `README.md`, sección "Running Locally Without Docker": añadir mención de `http://localhost:3000/docs` como URL de la documentación interactiva
  - En `README.md`, sección "Project Structure": actualizar el comentario de `swagger.ts` de `# Swagger/OpenAPI setup (scaffold — configure and call from main.ts)` a `# Swagger/OpenAPI setup — monta /docs y /docs-json cuando NODE_ENV=development`
  - En `.env.example`: añadir comentario opcional para `API_TITLE`, `API_DESCRIPTION` y `API_VERSION` con sus valores por defecto
  - _Requirements: (documentación del template)_

- [x] 9. Checkpoint final — Verificar que todos los tests pasan
  - Ejecutar `npm run test` (unit tests)
  - Ejecutar `npm run test:e2e` (E2E tests)
  - Confirmar que el build compila sin errores con `npm run build`
  - Preguntar al usuario si hay dudas antes de dar la feature por completada

## Notes

- Las sub-tareas marcadas con `*` son opcionales y pueden omitirse para un MVP más rápido
- La tarea 1 requiere acceso a red para instalar el paquete npm
- El hook de Kiro (tarea 7) se crea como archivo JSON — no requiere código TypeScript
- La firma aprobada de `setupSwagger` es `(app: INestApplication): void` sin `configService`
- El guard en `main.ts` usa `'production'` como default (safe default: Swagger deshabilitado si falta `NODE_ENV`)
