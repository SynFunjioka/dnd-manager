# Requirements Document

## Introduction

Este módulo permite al Dungeon Master registrar y gestionar personajes dentro de una campaña de D&D 5e. Un personaje puede representar a un jugador activo, un NPC, o un personaje temporal sin asignar. El DM tiene control exclusivo sobre los atributos mecánicos del personaje (HP, XP, stats), mientras que los jugadores pueden consultar la información que el sistema de visibilidad les permita. El módulo también mantiene un historial de cambios relevantes (daño, curación, experiencia, ajustes manuales) para garantizar trazabilidad durante y entre sesiones.

---

## Glossary

- **Character (Personaje)**: Entidad que representa a un participante narrativo o jugable dentro de una campaña. Puede estar asignada a un jugador o existir sin dueño.
- **Campaign (Campaña)**: Contenedor principal de la sesión de juego. Un personaje siempre pertenece a una campaña.
- **Dungeon_Master (DM)**: Usuario con rol `dungeon_master` en una campaña. Tiene acceso completo y control exclusivo sobre stats, HP y XP.
- **Player (Jugador)**: Usuario con rol `player` en una campaña. Puede visualizar información de personaje según visibilidad configurada.
- **Character_Owner**: Usuario jugador al que está asignado un personaje. Un personaje puede no tener dueño.
- **Stats**: Los seis atributos base de D&D 5e: Fuerza, Destreza, Constitución, Inteligencia, Sabiduría y Carisma. Cada uno es un entero entre 1 y 30.
- **HP**: Puntos de vida del personaje. Tiene un valor actual y un valor máximo. El valor actual no puede ser negativo ni superar el máximo.
- **XP**: Puntos de experiencia acumulados del personaje. Valor entero no negativo.
- **Level (Nivel)**: Nivel del personaje en D&D 5e, entre 1 y 20. Deriva del XP pero puede ser ajustado manualmente por el DM.
- **Character_Status**: Estado del personaje. Valores válidos: `active`, `dead`, `retired`, `missing`, `npc_temp`.
- **Visibility**: Nivel de acceso configurado sobre el personaje. Valores válidos: `dm_only`, `owner`, `campaign_players`.
- **History_Entry (Entrada de historial)**: Registro inmutable de un cambio significativo sobre el personaje.
- **History_Entry_Type**: Tipo de cambio registrado. Valores válidos: `damage`, `healing`, `xp_change`, `manual_adjustment`.
- **CharactersModule**: Módulo NestJS ubicado en `src/modules/characters` responsable de toda la lógica de personajes.
- **CharactersService**: Servicio que contiene la lógica de negocio del módulo de personajes.
- **CharactersController**: Controlador que expone los endpoints HTTP del módulo de personajes.

---

## Requirements

---

### Requirement 1: Creación de Personaje

**User Story:** Como Dungeon Master, quiero registrar un nuevo personaje dentro de una campaña, para tener documentados a todos los participantes de la historia.

#### Acceptance Criteria

1. WHEN un Dungeon_Master envía una solicitud de creación de personaje con nombre, raza, clase, nivel, stats (Fuerza, Destreza, Constitución, Inteligencia, Sabiduría, Carisma), HP máximo y estado válido, THE CharactersService SHALL crear y persistir el personaje asociado a la campaña indicada.
2. WHEN se crea un personaje sin `playerId`, THE CharactersModule SHALL aceptar la creación y dejar el campo `ownerId` como nulo, omitiendo cualquier validación sobre `ownerId`.
3. WHEN se crea un personaje, THE CharactersService SHALL establecer `currentHp` igual al valor de `maxHp` proporcionado.
4. WHEN se crea un personaje, THE CharactersService SHALL establecer `xp` en 0 si no se proporciona valor.
5. WHEN se crea un personaje con `visibility` no especificada, THE CharactersService SHALL asignar `visibility` igual a `dm_only` por defecto.
6. IF el `campaignId` no corresponde a una campaña existente, THEN THE CharactersService SHALL lanzar una excepción `NotFoundException`.
7. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
8. IF el `ownerId` proporcionado no es miembro activo de la campaña, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
9. IF algún stat tiene un valor fuera del rango [1, 30], THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
10. IF `maxHp` es menor o igual a 0, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
11. IF `level` está fuera del rango [1, 20], THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
12. THE CharactersModule SHALL exponer un endpoint `POST /campaigns/:campaignId/characters` protegido por autenticación JWT.

---

### Requirement 2: Consulta de Personajes

**User Story:** Como miembro de una campaña, quiero consultar los personajes disponibles, para conocer quiénes participan en la historia.

#### Acceptance Criteria

1. WHEN un Dungeon_Master consulta la lista de personajes de una campaña, THE CharactersService SHALL retornar todos los personajes de la campaña sin filtro de visibilidad.
2. WHEN un Player consulta la lista de personajes de una campaña, THE CharactersService SHALL retornar únicamente los personajes con `visibility` igual a `campaign_players` o aquellos cuyo `ownerId` coincida con el `userId` del solicitante.
3. WHEN un Player consulta un personaje con `visibility` igual a `owner` y el solicitante es el Character_Owner, THE CharactersService SHALL retornar el personaje completo.
4. IF el solicitante no es miembro de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException` antes de verificar la existencia del personaje.
5. IF el solicitante es miembro de la campaña y el personaje solicitado no existe o no pertenece a la campaña, THEN THE CharactersService SHALL lanzar una excepción `NotFoundException`.
6. IF un Player intenta consultar un personaje con `visibility` igual a `dm_only`, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
7. THE CharactersModule SHALL exponer un endpoint `GET /campaigns/:campaignId/characters` protegido por autenticación JWT.
8. THE CharactersModule SHALL exponer un endpoint `GET /campaigns/:campaignId/characters/:characterId` protegido por autenticación JWT.

---

### Requirement 3: Actualización de Datos del Personaje

**User Story:** Como Dungeon Master, quiero actualizar los datos narrativos y mecánicos de un personaje, para reflejar el progreso de la campaña.

#### Acceptance Criteria

1. WHEN un Dungeon_Master actualiza el nombre, raza, clase, notas o imagen de un personaje, THE CharactersService SHALL persistir los cambios sin registrar entrada de historial.
2. WHEN un Dungeon_Master actualiza el estado del personaje, THE CharactersService SHALL persistir el nuevo estado sin registrar entrada de historial.
3. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
4. IF el personaje no existe o no pertenece a la campaña, THEN THE CharactersService SHALL lanzar una excepción `NotFoundException`.
5. IF el estado enviado no es uno de los valores válidos de `Character_Status`, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
6. IF `level` enviado está fuera del rango [1, 20], THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
7. THE CharactersModule SHALL exponer un endpoint `PATCH /campaigns/:campaignId/characters/:characterId` protegido por autenticación JWT.

---

### Requirement 4: Modificación de HP (Puntos de Vida)

**User Story:** Como Dungeon Master, quiero modificar el HP actual de un personaje durante una sesión, para reflejar el combate y la curación en tiempo real.

#### Acceptance Criteria

1. WHEN el Dungeon_Master aplica daño a un personaje con cantidad `n > 0`, THE CharactersService SHALL reducir `currentHp` en `n` unidades, con un límite inferior de 0.
2. WHEN el Dungeon_Master aplica curación a un personaje con cantidad `n > 0`, THE CharactersService SHALL incrementar `currentHp` en `n` unidades, con un límite superior igual al `maxHp` del personaje.
3. WHEN se modifica el HP de un personaje (daño o curación), THE CharactersService SHALL crear una History_Entry de tipo `damage` o `healing` con la cantidad aplicada, descripción opcional, fecha actual y el `userId` del Dungeon_Master, independientemente de si el valor de `currentHp` cambió efectivamente.
4. WHEN el Dungeon_Master modifica el `maxHp` de un personaje, THE CharactersService SHALL persistir el nuevo valor y crear una History_Entry de tipo `manual_adjustment`.
5. WHILE `currentHp` es 0, THE CharactersModule SHALL mantener el personaje en su estado actual sin forzar un cambio automático de estado.
6. IF la cantidad `n` es menor o igual a 0, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
7. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
8. IF el personaje no existe o no pertenece a la campaña, THEN THE CharactersService SHALL lanzar una excepción `NotFoundException`.
9. THE CharactersModule SHALL exponer un endpoint `PATCH /campaigns/:campaignId/characters/:characterId/hp` protegido por autenticación JWT.

---

### Requirement 5: Modificación de XP (Experiencia)

**User Story:** Como Dungeon Master, quiero otorgar o ajustar puntos de experiencia de un personaje, para reflejar el avance narrativo y recompensar a los jugadores.

#### Acceptance Criteria

1. WHEN el Dungeon_Master otorga XP a un personaje con cantidad `n > 0`, THE CharactersService SHALL incrementar el campo `xp` del personaje en `n` unidades.
2. IF la cantidad de XP a otorgar es menor o igual a 0, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException` sin procesar la operación.
3. WHEN el Dungeon_Master ajusta el XP manualmente con un valor absoluto `v >= 0`, THE CharactersService SHALL establecer `xp` igual a `v`.
4. WHEN se modifica el XP de un personaje, THE CharactersService SHALL crear una History_Entry de tipo `xp_change` con la cantidad del delta (diferencia respecto al valor anterior), descripción opcional, fecha actual y `userId` del Dungeon_Master.
5. IF el resultado de la operación haría que `xp` sea negativo, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
6. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
7. THE CharactersModule SHALL exponer un endpoint `PATCH /campaigns/:campaignId/characters/:characterId/xp` protegido por autenticación JWT.

---

### Requirement 6: Modificación de Stats

**User Story:** Como Dungeon Master, quiero modificar los atributos base de un personaje, para reflejar cambios narrativos o correcciones.

#### Acceptance Criteria

1. WHEN el Dungeon_Master envía nuevos valores de stats para un personaje, THE CharactersService SHALL persistir los valores actualizados de los atributos indicados.
2. WHEN se modifican stats, THE CharactersService SHALL crear una History_Entry de tipo `manual_adjustment` que registre el campo modificado, el valor anterior y el valor nuevo en la descripción.
3. IF algún stat enviado tiene un valor fuera del rango [1, 30], THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
4. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
5. THE CharactersModule SHALL exponer un endpoint `PATCH /campaigns/:campaignId/characters/:characterId/stats` protegido por autenticación JWT.

---

### Requirement 7: Asignación de Personaje a Jugador

**User Story:** Como Dungeon Master, quiero asignar o reasignar un personaje a un jugador de la campaña, para gestionar quién controla cada personaje.

#### Acceptance Criteria

1. WHEN el Dungeon_Master asigna un personaje a un `playerId`, THE CharactersService SHALL actualizar el campo `ownerId` del personaje con el `userId` del jugador indicado.
2. WHEN el Dungeon_Master desvincula un personaje de su dueño, THE CharactersService SHALL establecer `ownerId` como nulo.
3. IF el `playerId` no es miembro activo de la campaña, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException` y prevenir tanto la asignación como la desvinculación del personaje.
4. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.
5. THE CharactersModule SHALL exponer un endpoint `PATCH /campaigns/:campaignId/characters/:characterId/owner` protegido por autenticación JWT.

---

### Requirement 8: Historial de Cambios del Personaje

**User Story:** Como Dungeon Master, quiero consultar el historial de cambios de un personaje, para tener trazabilidad completa de lo ocurrido durante la campaña.

#### Acceptance Criteria

1. THE CharactersService SHALL mantener un registro persistente de todas las History_Entry generadas por modificaciones de HP, XP y stats.
2. WHEN el Dungeon_Master consulta el historial de un personaje, THE CharactersService SHALL retornar todas las entradas ordenadas por fecha descendente.
3. THE CharactersModule SHALL almacenar en cada History_Entry: `type`, `amount`, `description` (opcional), `createdAt` y `responsibleUserId`.
4. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException` antes de verificar la existencia del personaje.
5. IF el solicitante es Dungeon_Master y el personaje no existe o no pertenece a la campaña, THEN THE CharactersService SHALL lanzar una excepción `NotFoundException`.
6. THE CharactersModule SHALL exponer un endpoint `GET /campaigns/:campaignId/characters/:characterId/history` protegido por autenticación JWT.

---

### Requirement 9: Acceso Rápido a HP y XP (Modo Sesión)

**User Story:** Como Dungeon Master, quiero tener endpoints optimizados para modificar HP y XP de múltiples personajes durante una sesión activa, para agilizar el combate sin interrumpir el ritmo del juego.

#### Acceptance Criteria

1. THE CharactersModule SHALL proveer endpoints dedicados y semánticamente claros para aplicar daño, curación y cambio de XP a un personaje individual de forma rápida.
2. WHEN el Dungeon_Master aplica una operación de HP o XP rápida, THE CharactersService SHALL procesar la operación y retornar el estado actualizado del personaje en la misma respuesta.
3. IF el solicitante no es Dungeon_Master de la campaña, THEN THE CharactersService SHALL lanzar una excepción `ForbiddenException`.

---

### Requirement 10: Visibilidad del Personaje

**User Story:** Como Dungeon Master, quiero configurar el nivel de visibilidad de un personaje, para controlar qué jugadores pueden ver su información.

#### Acceptance Criteria

1. WHEN el Dungeon_Master actualiza la visibilidad de un personaje a `dm_only`, THE CharactersService SHALL ocultar el personaje a todos los Players en las consultas de lista y detalle.
2. WHEN el Dungeon_Master actualiza la visibilidad a `owner`, THE CharactersService SHALL permitir que únicamente el Character_Owner vea el personaje.
3. WHEN el Dungeon_Master actualiza la visibilidad a `campaign_players`, THE CharactersService SHALL permitir que todos los miembros de la campaña vean el personaje.
4. IF el valor de visibilidad enviado no es uno de `dm_only`, `owner` o `campaign_players`, THEN THE CharactersService SHALL lanzar una excepción `BadRequestException`.
5. THE CharactersModule SHALL exponer el campo `visibility` como parte del endpoint `PATCH /campaigns/:campaignId/characters/:characterId`.

---

### Requirement 11: Integridad de Datos del Personaje (Propiedades Verificables)

**User Story:** Como desarrollador, quiero que el sistema garantice invariantes mecánicos del personaje en todo momento, para evitar estados inválidos en la base de datos.

#### Acceptance Criteria

1. THE CharactersService SHALL garantizar que `currentHp` es siempre mayor o igual a 0 para cualquier personaje persistido.
2. THE CharactersService SHALL garantizar que `currentHp` es siempre menor o igual a `maxHp` para cualquier personaje persistido.
3. THE CharactersService SHALL garantizar que `xp` es siempre mayor o igual a 0 para cualquier personaje persistido.
4. THE CharactersService SHALL garantizar que `level` se encuentra siempre en el rango [1, 20] para cualquier personaje persistido.
5. FOR ALL stats (strength, dexterity, constitution, intelligence, wisdom, charisma), THE CharactersService SHALL garantizar que el valor persiste en el rango [1, 30].
6. THE CharactersService SHALL garantizar que `maxHp` es siempre mayor o igual a 1 para cualquier personaje persistido.
7. FOR ALL History_Entry persistidas, THE CharactersModule SHALL garantizar que `responsibleUserId` corresponde a un usuario existente y miembro de la campaña en el momento del registro.
8. THE Pretty_Printer SHALL serializar un objeto Character a JSON y THE Parser SHALL deserializar dicho JSON de vuelta a un objeto Character equivalente (propiedad round-trip).
