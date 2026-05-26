# Requirements Document

## Introduction

Este módulo cubre la autenticación y gestión de usuarios para el sistema de gestión de campañas de D&D 5e. Permite a los usuarios registrarse, iniciar sesión y gestionar su perfil básico. La autenticación se implementa mediante JWT con estrategias de seguridad apropiadas (guards, middlewares). El módulo es la base sobre la que se construyen los demás módulos del sistema, ya que todos requieren un usuario autenticado para operar.

El módulo incluye seeds para poblar el entorno de prueba con usuarios de ejemplo.

## Glossary

- **Auth_Service**: Servicio NestJS responsable del registro, inicio de sesión y emisión de tokens JWT.
- **Users_Service**: Servicio NestJS responsable de la gestión del perfil de usuario.
- **JWT**: JSON Web Token. Token firmado que representa la identidad del usuario autenticado.
- **JWT_Guard**: Guard de NestJS que valida el token JWT en cada solicitud protegida.
- **JWT_Strategy**: Estrategia Passport que extrae y valida el payload del JWT.
- **Password_Hasher**: Utilidad responsable de hashear y verificar contraseñas usando bcrypt.
- **User**: Entidad que representa a un usuario registrado en el sistema.
- **Authenticated_User**: Usuario que ha completado el inicio de sesión y posee un JWT válido.
- **Seed**: Script que inserta datos de prueba en la base de datos para el entorno de desarrollo/pruebas.
- **Access_Token**: JWT de corta duración emitido al autenticarse exitosamente.
- **Refresh_Token**: Token de larga duración utilizado para obtener nuevos Access_Tokens sin re-autenticarse.

---

## Requirements

### Requirement 1: Registro de usuarios

**User Story:** Como visitante, quiero registrarme con mi correo y contraseña, para poder acceder al sistema y gestionar mis campañas de D&D 5e.

#### Acceptance Criteria

1. WHEN un visitante envía un correo electrónico válido, un nombre de usuario y una contraseña que cumple los requisitos mínimos, THE Auth_Service SHALL crear un nuevo User en la base de datos con la contraseña hasheada mediante bcrypt.
2. WHEN el registro es exitoso, THE Auth_Service SHALL retornar un Access_Token y un Refresh_Token válidos junto con los datos públicos del usuario creado.
3. IF el correo electrónico ya existe en la base de datos, THEN THE Auth_Service SHALL retornar un error de conflicto (HTTP 409) con el mensaje "El correo electrónico ya está registrado".
4. IF el nombre de usuario ya existe en la base de datos, THEN THE Auth_Service SHALL retornar un error de conflicto (HTTP 409) con el mensaje "El nombre de usuario ya está en uso".
5. IF la contraseña tiene menos de 8 caracteres, THEN THE Auth_Service SHALL retornar un error de validación (HTTP 400) indicando el requisito mínimo de longitud.
6. IF el correo electrónico no tiene formato válido, THEN THE Auth_Service SHALL retornar un error de validación (HTTP 400) indicando el formato requerido.
7. THE Auth_Service SHALL almacenar únicamente el hash de la contraseña y nunca la contraseña en texto plano.

---

### Requirement 2: Inicio de sesión

**User Story:** Como usuario registrado, quiero iniciar sesión con mi correo y contraseña, para obtener acceso autenticado al sistema.

#### Acceptance Criteria

1. WHEN un usuario envía credenciales válidas (correo existente y contraseña correcta), THE Auth_Service SHALL retornar un Access_Token y un Refresh_Token válidos junto con los datos públicos del usuario, sin retornar ningún error simultáneamente.
2. IF el correo electrónico no existe en la base de datos, THEN THE Auth_Service SHALL retornar un error de autenticación (HTTP 401) con el mensaje "Credenciales inválidas", sin retornar tokens.
3. IF la contraseña no coincide con el hash almacenado, THEN THE Auth_Service SHALL retornar un error de autenticación (HTTP 401) con el mensaje "Credenciales inválidas", sin retornar tokens.
4. THE Auth_Service SHALL utilizar el mismo mensaje de error para correo inexistente y contraseña incorrecta, para evitar enumeración de usuarios.
5. THE Access_Token SHALL tener una duración de 15 minutos.
6. THE Refresh_Token SHALL tener una duración de 7 días.

---

### Requirement 3: Renovación de token (Refresh)

**User Story:** Como usuario autenticado, quiero renovar mi sesión sin volver a ingresar mis credenciales, para mantener el acceso continuo al sistema.

#### Acceptance Criteria

1. WHEN un Authenticated_User envía un Refresh_Token válido y no expirado, THE Auth_Service SHALL emitir un nuevo Access_Token y un nuevo Refresh_Token.
2. IF el Refresh_Token está expirado, THEN THE Auth_Service SHALL retornar un error de autenticación (HTTP 401) con el mensaje "Sesión expirada, inicia sesión nuevamente".
3. IF el Refresh_Token tiene una firma inválida o está malformado, THEN THE Auth_Service SHALL retornar un error de autenticación (HTTP 401).
4. THE Auth_Service SHALL invalidar el Refresh_Token anterior al emitir uno nuevo (rotación de tokens).

---

### Requirement 4: Cierre de sesión

**User Story:** Como usuario autenticado, quiero cerrar sesión de forma segura, para que mis tokens queden invalidados.

#### Acceptance Criteria

1. WHEN un Authenticated_User solicita cerrar sesión con un Access_Token válido, THE Auth_Service SHALL invalidar el Refresh_Token asociado a la sesión activa.
2. WHEN el cierre de sesión es exitoso, THE Auth_Service SHALL retornar una respuesta HTTP 200 confirmando la operación.
3. IF el Access_Token es inválido o está expirado, THEN THE JWT_Guard SHALL rechazar la solicitud con HTTP 401 antes de que llegue al Auth_Service.

---

### Requirement 5: Protección de rutas mediante JWT

**User Story:** Como sistema, quiero que todas las rutas privadas requieran un JWT válido, para garantizar que solo usuarios autenticados accedan a recursos protegidos.

#### Acceptance Criteria

1. WHILE una ruta está marcada como protegida, THE JWT_Guard SHALL validar el Access_Token presente en el header `Authorization: Bearer <token>` y denegar completamente el acceso antes de continuar con el procesamiento de la solicitud cuando la validación falle.
2. IF el Access_Token está ausente en una ruta protegida, THEN THE JWT_Guard SHALL retornar HTTP 401 con el mensaje "Token de acceso requerido".
3. IF el Access_Token está expirado, THEN THE JWT_Guard SHALL retornar HTTP 401 con el mensaje "Token de acceso expirado".
4. IF el Access_Token tiene una firma inválida, THEN THE JWT_Guard SHALL retornar HTTP 401 con el mensaje "Token de acceso inválido".
5. WHEN el Access_Token es válido, THE JWT_Strategy SHALL inyectar los datos del usuario autenticado en el contexto de la solicitud.

---

### Requirement 6: Consulta del perfil propio

**User Story:** Como usuario autenticado, quiero consultar mi perfil, para ver mis datos actuales en el sistema.

#### Acceptance Criteria

1. WHEN un Authenticated_User solicita su perfil, THE Users_Service SHALL retornar los datos públicos disponibles del usuario: id, nombre de usuario, correo electrónico, nombre completo opcional, fecha de creación y fecha de última actualización. WHEN alguno de los campos opcionales no está presente, THE Users_Service SHALL retornar HTTP 200 con los campos disponibles.
2. THE Users_Service SHALL nunca incluir el hash de la contraseña ni el Refresh_Token en la respuesta del perfil.
3. IF el usuario asociado al JWT no existe en la base de datos, THEN THE Users_Service SHALL retornar HTTP 404 con el mensaje "Usuario no encontrado".

---

### Requirement 7: Actualización del perfil

**User Story:** Como usuario autenticado, quiero actualizar mi nombre de usuario y nombre completo, para mantener mi información al día.

#### Acceptance Criteria

1. WHEN un Authenticated_User envía datos válidos de actualización de perfil, THE Users_Service SHALL actualizar únicamente los campos proporcionados y retornar el perfil actualizado.
2. IF el nuevo nombre de usuario ya está en uso por otro usuario, THEN THE Users_Service SHALL retornar HTTP 409 con el mensaje "El nombre de usuario ya está en uso".
3. THE Users_Service SHALL permitir actualizar: nombre de usuario y nombre completo.
4. THE Users_Service SHALL ignorar cualquier intento de actualizar el correo electrónico o la contraseña a través de este endpoint.

---

### Requirement 8: Cambio de contraseña

**User Story:** Como usuario autenticado, quiero cambiar mi contraseña, para mantener la seguridad de mi cuenta.

#### Acceptance Criteria

1. WHEN un Authenticated_User envía la contraseña actual correcta y una nueva contraseña válida, THE Auth_Service SHALL actualizar el hash de la contraseña en la base de datos.
2. WHEN el cambio de contraseña es exitoso, THE Auth_Service SHALL invalidar todos los Refresh_Tokens activos del usuario, forzando un nuevo inicio de sesión.
3. IF la contraseña actual no coincide con el hash almacenado, THEN THE Auth_Service SHALL retornar HTTP 401 con el mensaje "Contraseña actual incorrecta" sin realizar ningún cambio en la base de datos.
4. IF la nueva contraseña tiene menos de 8 caracteres, THEN THE Auth_Service SHALL retornar HTTP 400 indicando el requisito mínimo de longitud.
5. IF la nueva contraseña es idéntica a la contraseña actual, THEN THE Auth_Service SHALL retornar HTTP 400 con el mensaje "La nueva contraseña debe ser diferente a la actual".

---

### Requirement 9: Seeds para entorno de prueba

**User Story:** Como desarrollador, quiero que el entorno de prueba tenga usuarios precargados, para poder probar el sistema sin necesidad de registrar usuarios manualmente.

#### Acceptance Criteria

1. THE Seed SHALL crear al menos 3 usuarios de prueba con contraseñas conocidas y hasheadas correctamente mediante bcrypt.
2. THE Seed SHALL ser idempotente: ejecutarlo múltiples veces no deberá crear duplicados ni lanzar errores.
3. THE Seed SHALL incluir al menos un usuario con el rol conceptual de administrador de pruebas y al menos dos usuarios regulares.
4. WHEN el Seed se ejecuta en un entorno que no es producción, THE Seed SHALL completar la operación sin errores y registrar en consola los usuarios creados o ya existentes. IF ocurre cualquier error durante la ejecución del Seed, THEN THE Seed SHALL abortar la operación inmediatamente y registrar el error en consola.
5. IF el Seed detecta que el entorno es producción en cualquier punto de su ejecución, THEN THE Seed SHALL revertir cualquier cambio realizado en la base de datos y abortar con un mensaje de error claro.
