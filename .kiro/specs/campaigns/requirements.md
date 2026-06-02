# Requirements Document

## Introduction

Este módulo cubre la gestión integral de campañas de D&D 5e dentro del sistema. Incluye el dashboard principal donde los usuarios visualizan sus campañas según el rol que desempeñan (Dungeon Master o Jugador), el ciclo completo de vida de una campaña (creación, edición, cambio de estado, eliminación, transferencia de propiedad), y la gestión de miembros con sus roles dentro de cada campaña.

El módulo se implementará en `src/modules/campaigns` siguiendo los estándares de arquitectura NestJS del proyecto, con controladores delgados, servicios con la lógica de negocio, DTOs validados con `class-validator` y guards JWT ya existentes.

---

## Glossary

- **Campaign (Campaña)**: Entidad central del sistema que agrupa todos los recursos de una partida de D&D 5e. Tiene exactamente un Dungeon Master activo y puede tener múltiples jugadores.
- **CampaignMember (Miembro de Campaña)**: Relación entre un usuario y una campaña, con un rol asignado.
- **Dungeon_Master (DM)**: Usuario con rol de maestro de juego dentro de una campaña. Tiene control total sobre la información de la campaña.
- **Player (Jugador)**: Usuario con rol de participante en una campaña. Sólo puede visualizar la información que el sistema de visibilidad permita.
- **CampaignRole**: Enumeración de los roles posibles dentro de una campaña: `dungeon_master` o `player`.
- **CampaignStatus**: Estado del ciclo de vida de una campaña: `active`, `paused` o `finished`.
- **Dashboard**: Vista principal que muestra al usuario autenticado todas las campañas en las que participa, agrupadas por su rol.
- **User**: Usuario autenticado existente en el sistema, gestionado por el módulo `users`.
- **Campaign_Service**: Servicio NestJS que contiene la lógica de negocio del módulo de campañas.
- **System**: La aplicación backend NestJS en su conjunto.

---

## Requirements

### Requirement 1: Dashboard de campañas del usuario

**User Story:** Como usuario autenticado, quiero ver un dashboard con todas mis campañas agrupadas por mi rol, para identificar rápidamente en cuáles soy Dungeon Master y en cuáles soy jugador.

#### Acceptance Criteria

1. WHEN un usuario autenticado consulta su dashboard, THE Dashboard SHALL retornar las campañas donde el usuario es Dungeon_Master y las campañas donde el usuario es Player en colecciones separadas.
2. WHEN un usuario no pertenece a ninguna campaña, THE Dashboard SHALL retornar colecciones vacías sin errores.
3. FOR EACH campaña del dashboard, THE Dashboard SHALL incluir: nombre, descripción, imagen opcional, estado de la campaña y rol del usuario dentro de ella.
4. WHEN un usuario autenticado accede al dashboard, THE System SHALL proteger el endpoint mediante el JwtAuthGuard.

---

### Requirement 2: Creación de campañas

**User Story:** Como usuario autenticado, quiero crear una campaña nueva, para poder iniciar una partida de D&D 5e como Dungeon Master.

#### Acceptance Criteria

1. WHEN un usuario autenticado envía una solicitud de creación con datos válidos, THE Campaign_Service SHALL crear la campaña y asignar automáticamente al usuario creador como Dungeon_Master con rol `dungeon_master`.
2. THE Campaign_Service SHALL persistir los siguientes campos al crear una campaña: nombre, descripción, sistema de juego (fijo como `dnd_5e`), estado inicial (`active`) e imagen opcional.
3. IF el nombre de la campaña no se proporciona o está vacío, THEN THE Campaign_Service SHALL lanzar una `BadRequestException` de forma inmediata, antes de ejecutar cualquier otra operación de persistencia.
4. WHEN la campaña es creada exitosamente, THE Campaign_Service SHALL retornar la campaña completa con su identificador único y los datos del miembro DM.

---

### Requirement 3: Consulta y detalle de campaña

**User Story:** Como miembro de una campaña, quiero acceder al detalle de una campaña específica, para ver su información completa.

#### Acceptance Criteria

1. WHEN un usuario autenticado consulta una campaña por su identificador, THE Campaign_Service SHALL verificar que el usuario sea miembro activo de la campaña antes de retornar los datos.
2. IF el usuario no es miembro de la campaña solicitada, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException`.
3. IF la campaña no existe, THEN THE Campaign_Service SHALL lanzar una `NotFoundException`.
4. WHEN el usuario es Dungeon_Master, THE Campaign_Service SHALL retornar el detalle completo de la campaña.
5. WHEN el usuario es Player, THE Campaign_Service SHALL retornar únicamente la información con visibilidad permitida para jugadores.

---

### Requirement 4: Edición de campaña

**User Story:** Como Dungeon Master, quiero editar los datos de mi campaña, para mantener la información actualizada.

#### Acceptance Criteria

1. WHEN el Dungeon_Master envía una solicitud de actualización con datos válidos, THE Campaign_Service SHALL actualizar los campos modificables de la campaña: nombre, descripción e imagen opcional.
2. IF el usuario que solicita la edición no es el Dungeon_Master de la campaña, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException` sin ejecutar ninguna operación de actualización.
3. IF la campaña no existe, THEN THE Campaign_Service SHALL lanzar una `NotFoundException`.
4. THE Campaign_Service SHALL mantener el campo `sistema_de_juego` inmutable tras la creación.

---

### Requirement 5: Gestión del estado de la campaña

**User Story:** Como Dungeon Master, quiero cambiar el estado de mi campaña, para reflejar su situación actual (activa, pausada o finalizada).

#### Acceptance Criteria

1. WHEN el Dungeon_Master solicita un cambio de estado con un valor válido, THE Campaign_Service SHALL actualizar el estado de la campaña al nuevo valor.
2. THE Campaign_Service SHALL aceptar únicamente los estados: `active`, `paused` y `finished`.
3. IF el valor de estado enviado no pertenece a los valores permitidos, THEN THE Campaign_Service SHALL lanzar una `BadRequestException`.
4. IF el usuario que solicita el cambio de estado no es el Dungeon_Master de la campaña, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException`.

---

### Requirement 6: Transferencia de propiedad de campaña

**User Story:** Como Dungeon Master, quiero transferir la propiedad de mi campaña a otro miembro, para que otro usuario pueda asumir el rol de Dungeon Master.

#### Acceptance Criteria

1. WHEN el Dungeon_Master solicita transferir la propiedad a un usuario objetivo, THE Campaign_Service SHALL cambiar el rol del usuario objetivo a `dungeon_master` y el rol del DM anterior a `player`.
2. IF el usuario objetivo no es miembro activo de la campaña, THEN THE Campaign_Service SHALL lanzar una `BadRequestException`.
3. IF el usuario que solicita la transferencia no es el Dungeon_Master actual, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException`.
4. WHILE se ejecuta la transferencia, THE Campaign_Service SHALL garantizar que la campaña tenga exactamente un Dungeon_Master activo en todo momento.
5. IF la campaña no tiene ningún Dungeon_Master activo al momento de intentar una transferencia, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException` y prevenir la operación.

---

### Requirement 7: Adición de jugadores a una campaña

**User Story:** Como Dungeon Master, quiero agregar jugadores a mi campaña, para que puedan participar en la partida.

#### Acceptance Criteria

1. WHEN el Dungeon_Master envía una solicitud de adición con el identificador de un usuario válido, THE Campaign_Service SHALL crear un CampaignMember con rol `player` para ese usuario en la campaña.
2. IF el usuario a agregar ya es miembro de la campaña, THEN THE Campaign_Service SHALL lanzar una `ConflictException`.
3. IF el usuario a agregar no existe en el sistema, THEN THE Campaign_Service SHALL lanzar una `NotFoundException`.
4. IF el usuario que realiza la solicitud no es el Dungeon_Master de la campaña, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException`.
5. THE Campaign_Service SHALL permitir agregar múltiples jugadores diferentes a una misma campaña en invocaciones sucesivas.

---

### Requirement 8: Consulta de miembros de una campaña

**User Story:** Como miembro de una campaña, quiero consultar la lista de miembros, para conocer quiénes participan y con qué rol.

#### Acceptance Criteria

1. WHEN un miembro consulta los miembros de una campaña, THE Campaign_Service SHALL verificar primero que el usuario sea miembro de la campaña, y si la verificación pasa, retornar la lista de miembros con su identificador de usuario, nombre, correo electrónico y rol dentro de la campaña.
2. IF el usuario que consulta no es miembro de la campaña, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException` sin verificar la existencia de la campaña.
3. IF la campaña no existe, THEN THE Campaign_Service SHALL lanzar una `NotFoundException`.

---

### Requirement 9: Eliminación de jugadores de una campaña

**User Story:** Como Dungeon Master, quiero eliminar a un jugador de mi campaña, para gestionar la membresía activa.

#### Acceptance Criteria

1. WHEN el Dungeon_Master solicita eliminar a un jugador, THE Campaign_Service SHALL remover el CampaignMember correspondiente de la campaña.
2. IF el usuario objetivo no es miembro de la campaña, THEN THE Campaign_Service SHALL lanzar una `NotFoundException`.
3. IF el usuario que realiza la solicitud no es el Dungeon_Master de la campaña, THEN THE Campaign_Service SHALL lanzar una `ForbiddenException`.
4. THE Campaign_Service SHALL impedir que el Dungeon_Master activo se elimine a sí mismo de la campaña mediante esta operación, lanzando una `BadRequestException`, salvo que previamente haya transferido el rol de Dungeon_Master a otro miembro.

---

### Requirement 10: Reglas de negocio e integridad del dominio

**User Story:** Como sistema, quiero aplicar las reglas de negocio del dominio de campañas, para garantizar la integridad de los datos en todo momento.

#### Acceptance Criteria

1. THE Campaign_Service SHALL garantizar que cada campaña tenga exactamente un Dungeon_Master activo en todo momento (RB-01).
2. WHEN se transfiere la propiedad de una campaña, THE Campaign_Service SHALL completar el cambio de ambos roles en una operación atómica (RB-02).
3. WHEN un usuario autenticado accede a cualquier endpoint del módulo de campañas, THE System SHALL requerir un JWT válido mediante el JwtAuthGuard.
4. WHEN el Dungeon_Master consulta su campaña, THE Campaign_Service SHALL retornar toda la información sin restricciones de visibilidad (RF-17).
5. WHEN un Player consulta su campaña, THE Campaign_Service SHALL aplicar las restricciones de visibilidad definidas por el sistema (RF-18, RB-16).
