# Design Document: swagger-api-docs

## Overview

Esta feature integra Swagger/OpenAPI en el template NestJS para documentar las rutas de la API de forma interactiva. La documentación se habilita exclusivamente en entorno `development` y permanece deshabilitada en `production` y `test`. La implementación sigue el patrón ya establecido en el template: una función de setup en `src/docs/swagger.ts` que se invoca desde `main.ts`, usando `ConfigService` para leer `NODE_ENV`.

La integración requiere añadir `@nestjs/swagger` como dependencia de producción, aplicar decoradores `@ApiTags` y `@ApiResponse` al `HealthController` existente, y configurar un hook de Kiro que recuerde al desarrollador mantener los decoradores actualizados al editar controladores o DTOs.

### Decisiones de diseño clave

- **`setupSwagger` como función pura de setup**: No se crea un módulo NestJS ni un servicio — una función es suficiente para este caso de uso. Mantiene la simplicidad del template.
- **Guard de entorno en `main.ts`**: La decisión de llamar o no a `setupSwagger` se toma en `main.ts`, no dentro de la función. Esto hace el flujo explícito y fácil de leer.
- **`@nestjs/swagger` como dependencia de producción**: Aunque Swagger solo se monta en desarrollo, los decoradores (`@ApiTags`, `@ApiResponse`, `@ApiProperty`) se usan en controladores y DTOs que se compilan para producción. Instalarla como `devDependency` causaría errores en el build de producción.

---

## Architecture

El flujo de inicialización de Swagger se integra en el bootstrap existente de la aplicación:

```mermaid
flowchart TD
    A[main.ts: bootstrap] --> B[NestFactory.create]
    B --> C[app.get ConfigService]
    C --> D{NODE_ENV === development?}
    D -- Sí --> E[setupSwagger app, configService]
    D -- No --> F[Skip — no Swagger routes mounted]
    E --> G[DocumentBuilder: título, descripción, versión]
    G --> H[SwaggerModule.createDocument]
    H --> I[SwaggerModule.setup /docs]
    I --> J[Swagger UI en /docs]
    I --> K[OpenAPI JSON en /docs-json]
```

La función `setupSwagger` vive en `src/docs/swagger.ts` y es invocada condicionalmente desde `main.ts`. No hay dependencias circulares ni módulos adicionales.

---

## Components and Interfaces

### `src/docs/swagger.ts` — función `setupSwagger`

Responsabilidad única: construir el documento OpenAPI y montar la UI.

```typescript
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('NestJS Template API')
    .setDescription('API documentation for the NestJS Docker Template')
    .setVersion('1.0')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);
}
```

**Notas de diseño:**
- La firma `(app: INestApplication): void` es simple y suficiente para un template.
- Los metadatos del documento (título, descripción, versión) están hardcodeados con valores por defecto razonables. Quien clone el template puede editarlos directamente en `swagger.ts` — no hay necesidad de exponerlos como variables de entorno en un template base.
- `SwaggerModule.setup('docs', ...)` monta automáticamente tanto `/docs` (UI) como `/docs-json` (esquema JSON).

### `src/main.ts` — integración en bootstrap

La lógica de habilitación condicional vive en `main.ts`:

```typescript
import { setupSwagger } from './docs/swagger';

async function bootstrap() {
  // ... setup existente ...

  if (configService.get<string>('NODE_ENV') === 'development') {
    setupSwagger(app);
  }

  await app.listen(port);
}
```

### `src/modules/health/health.controller.ts` — decoradores Swagger

El `HealthController` existente recibe los decoradores necesarios:

```typescript
import { ApiTags, ApiOkResponse } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ description: 'Application is healthy', schema: { example: { status: 'ok' } } })
  check(): HealthCheckResult {
    return this.healthService.check();
  }
}
```

### Hook de Kiro — `.kiro/hooks/swagger-docs-reminder.json`

El hook se configura para activarse al editar controladores o DTOs y recordar al desarrollador revisar los decoradores de Swagger.

---

## Data Models

Esta feature no introduce modelos de datos propios. Los tipos relevantes son los que provee `@nestjs/swagger`:

| Tipo | Origen | Uso |
|------|--------|-----|
| `OpenAPIObject` | `@nestjs/swagger` | Documento OpenAPI generado por `SwaggerModule.createDocument` |
| `INestApplication` | `@nestjs/common` | Instancia de la app NestJS pasada a `setupSwagger` |

### Variables de entorno relevantes

| Variable | Tipo | Requerida | Default | Descripción |
|----------|------|-----------|---------|-------------|
| `NODE_ENV` | string | No | `development` | Controla si Swagger se monta |

> `API_TITLE`, `API_DESCRIPTION` y `API_VERSION` no se leen en tiempo de ejecución. Los valores están hardcodeados en `swagger.ts` y se modifican directamente en el código al clonar el template.

---

## Correctness Properties

Esta feature no es candidata a property-based testing. Las razones son:

1. **`setupSwagger` es una operación de setup con efectos secundarios** — monta rutas en la aplicación NestJS. No hay una función pura con input/output que se pueda verificar con propiedades universales.
2. **La lógica de habilitación condicional es determinista y binaria** — `NODE_ENV === 'development'` es un check de igualdad simple. No hay espacio de inputs que explorar con 100+ iteraciones.
3. **Los decoradores son metadatos estáticos** — `@ApiTags`, `@ApiResponse` se aplican en tiempo de compilación. No hay lógica de transformación que testear con PBT.
4. **La integración con `@nestjs/swagger`** es comportamiento de una librería externa, no código propio.

El testing apropiado para esta feature es: tests unitarios con ejemplos concretos y tests de integración/E2E.

---

## Error Handling

### Errores en tiempo de arranque

| Escenario | Comportamiento esperado |
|-----------|------------------------|
| `NODE_ENV` con valor inválido | El schema Joi existente rechaza el valor y detiene el arranque con mensaje claro |
| `@nestjs/swagger` no instalado | Error de módulo en tiempo de compilación — se resuelve instalando la dependencia |
| `setupSwagger` lanza excepción | La excepción se propaga al bootstrap y detiene el arranque (comportamiento NestJS estándar) |

### Errores en tiempo de ejecución

`setupSwagger` no lanza errores en condiciones normales. `SwaggerModule.setup` puede fallar si:
- La ruta `/docs` ya está registrada por otro middleware — no aplica en este template.
- La instancia `app` no es válida — imposible si se llama desde `bootstrap()` correctamente.

No se añade manejo de errores adicional en `setupSwagger` — si falla, es un error de configuración que debe ser visible al desarrollador.

---

## Testing Strategy

Esta feature no usa property-based testing (ver sección Correctness Properties). El testing se basa en tests unitarios con ejemplos concretos y un test E2E.

### Tests unitarios — `src/docs/swagger.spec.ts`

Verifican el comportamiento de `setupSwagger` con un mock de `INestApplication`:

| Test | Qué verifica |
|------|-------------|
| Llama a `SwaggerModule.setup` con la ruta `'docs'` | Req 1.3 — UI montada en `/docs` |
| Llama a `SwaggerModule.createDocument` | Req 1.2 — documento construido |
| Construye el documento con título, descripción y versión hardcodeados | Req 1.2 — metadatos correctos |

### Tests unitarios — `src/modules/health/health.controller.spec.ts`

Verifican que los decoradores Swagger están presentes usando `Reflect.getMetadata`:

| Test | Qué verifica |
|------|-------------|
| `HealthController` tiene metadata `@ApiTags('Health')` | Req 4.3 |
| El método `check` tiene metadata `@ApiOkResponse` con status 200 | Req 5.3 |

### Test E2E — `test/app.e2e-spec.ts`

Se añade un caso al test E2E existente:

| Test | Qué verifica |
|------|-------------|
| `GET /docs` retorna 200 cuando `NODE_ENV=development` | Req 2.1 — UI accesible en desarrollo |
| `GET /docs-json` retorna 200 y JSON válido cuando `NODE_ENV=development` | Req 1.4 — esquema JSON expuesto |

> El test E2E de producción (`NODE_ENV=production`) no se incluye en el suite estándar porque requeriría levantar la app con una configuración diferente. Se documenta como test manual en el README.

### Verificación manual

Para verificar el comportamiento en producción:
```bash
NODE_ENV=production npm run start:dev
# GET /docs debe retornar 404
```
