# Requirements Document

## Introduction

Esta feature integra Swagger/OpenAPI en el template NestJS para documentar todas las rutas de la API de forma clara y ordenada. La documentación se habilita exclusivamente en entorno de desarrollo (`NODE_ENV=development`) y permanece deshabilitada en producción. Adicionalmente, se configura un hook de Kiro que mantiene la documentación actualizada automáticamente cuando se modifican controladores o DTOs.

## Glossary

- **SwaggerSetup**: Módulo responsable de inicializar y configurar la documentación OpenAPI en la aplicación NestJS.
- **DocumentBuilder**: Clase de `@nestjs/swagger` usada para construir la configuración del documento OpenAPI.
- **SwaggerDocument**: El objeto OpenAPI generado a partir de la aplicación NestJS y su configuración.
- **SwaggerUI**: La interfaz web interactiva que expone la documentación en una ruta HTTP.
- **ConfigService**: Servicio de `@nestjs/config` que provee acceso a las variables de entorno validadas.
- **ValidationSchema**: Esquema Joi en `src/config/validation.schema.ts` que valida las variables de entorno al arrancar la aplicación.
- **NODE_ENV**: Variable de entorno que indica el entorno de ejecución (`development`, `production`, `test`).
- **ApiDecorator**: Cualquier decorador de `@nestjs/swagger` aplicado a controladores, métodos o DTOs para enriquecer la documentación.
- **KiroHook**: Automatización configurada en Kiro que ejecuta una acción cuando ocurre un evento en el IDE.

---

## Requirements

### Requirement 1: Instalación y configuración base de Swagger

**User Story:** Como desarrollador que clona el template, quiero que Swagger esté preconfigurado, para poder documentar mis APIs sin configuración adicional.

#### Acceptance Criteria

1. THE **SwaggerSetup** SHALL exportar una función `setupSwagger(app, configService)` que reciba la instancia de la aplicación NestJS y el `ConfigService`.
2. THE **SwaggerSetup** SHALL construir el documento OpenAPI con título, descripción, versión y etiquetas base usando `DocumentBuilder`.
3. WHEN `setupSwagger` es invocado, THE **SwaggerSetup** SHALL montar la **SwaggerUI** en la ruta `/docs`.
4. THE **SwaggerSetup** SHALL exponer el JSON del esquema OpenAPI en la ruta `/docs-json`.

---

### Requirement 2: Habilitación exclusiva en entorno de desarrollo

**User Story:** Como responsable del proyecto, quiero que Swagger solo esté disponible en desarrollo, para evitar exponer la estructura interna de la API en producción.

#### Acceptance Criteria

1. WHEN `NODE_ENV` es `development`, THE **SwaggerSetup** SHALL inicializarse y montar la **SwaggerUI** al arrancar la aplicación.
2. WHEN `NODE_ENV` es `production`, THE **SwaggerSetup** SHALL omitir la inicialización y no montar ninguna ruta de documentación.
3. WHEN `NODE_ENV` es `test`, THE **SwaggerSetup** SHALL omitir la inicialización y no montar ninguna ruta de documentación.
4. THE **SwaggerSetup** SHALL obtener el valor de `NODE_ENV` exclusivamente a través del **ConfigService**, sin acceder a `process.env` directamente.

---

### Requirement 3: Validación de variable de entorno

**User Story:** Como desarrollador, quiero que `NODE_ENV` sea validada al arrancar la aplicación, para detectar configuraciones incorrectas antes de que la app esté en ejecución.

#### Acceptance Criteria

1. THE **ValidationSchema** SHALL aceptar únicamente los valores `development`, `production` y `test` para la variable `NODE_ENV`.
2. IF `NODE_ENV` contiene un valor no permitido, THEN THE **ValidationSchema** SHALL lanzar un error de validación que detenga el arranque de la aplicación.
3. THE **ValidationSchema** SHALL asignar el valor por defecto `development` cuando `NODE_ENV` no está definida.

> **Nota:** Los criterios 1, 2 y 3 ya están implementados en `src/config/validation.schema.ts`. Este requisito documenta el comportamiento existente que la feature depende.

---

### Requirement 4: Documentación de rutas existentes con decoradores ApiTags

**User Story:** Como consumidor de la API, quiero que cada controlador esté etiquetado con `@ApiTags`, para que las rutas aparezcan agrupadas y ordenadas en la **SwaggerUI**.

#### Acceptance Criteria

1. THE **SwaggerSetup** SHALL configurar el documento OpenAPI de forma que los controladores sin `@ApiTags` explícito aparezcan bajo una etiqueta por defecto.
2. WHEN un controlador tiene el decorador `@ApiTags`, THE **SwaggerDocument** SHALL agrupar todos sus endpoints bajo esa etiqueta en la **SwaggerUI**.
3. THE **HealthController** SHALL tener el decorador `@ApiTags('Health')` aplicado para que sus rutas aparezcan agrupadas correctamente.

---

### Requirement 5: Documentación de respuestas HTTP con decoradores ApiResponse

**User Story:** Como consumidor de la API, quiero ver los posibles códigos de respuesta de cada endpoint, para integrar la API sin necesidad de leer el código fuente.

#### Acceptance Criteria

1. WHEN un endpoint retorna una respuesta exitosa, THE **ApiDecorator** `@ApiResponse` o `@ApiOkResponse` SHALL estar aplicado en el método del controlador indicando el código HTTP y el tipo de respuesta.
2. WHEN un endpoint puede retornar un error conocido, THE **ApiDecorator** `@ApiResponse` SHALL estar aplicado indicando el código HTTP de error correspondiente.
3. THE **HealthController** SHALL tener documentados al menos los códigos de respuesta `200` en su endpoint `GET /health`.

---

### Requirement 6: Hook de Kiro para mantener la documentación actualizada

**User Story:** Como desarrollador, quiero que Kiro me recuerde actualizar los decoradores de Swagger cuando modifico controladores o DTOs, para que la documentación no quede desactualizada.

#### Acceptance Criteria

1. THE **KiroHook** SHALL activarse cuando se edite cualquier archivo que coincida con los patrones `src/**/*.controller.ts` o `src/**/*.dto.ts`.
2. WHEN el **KiroHook** se activa, THE **KiroHook** SHALL instruir al agente para que revise si los decoradores de Swagger (`@ApiTags`, `@ApiResponse`, `@ApiProperty`) están presentes y actualizados en el archivo modificado.
3. WHEN el **KiroHook** detecta decoradores faltantes o desactualizados, THE **KiroHook** SHALL sugerir las adiciones necesarias al desarrollador.
4. THE **KiroHook** SHALL ejecutarse únicamente como una revisión no bloqueante, sin interrumpir el flujo de edición del desarrollador.
