# Sistema de Gestión de Campañas para Dungeon Masters — Descripción General y Requerimientos

## Descripción General del Sistema

El sistema será una aplicación web enfocada en la gestión integral de campañas de rol de mesa basadas específicamente en la quinta edición de Dungeons & Dragons (D&D 5e) de Wizards of the Coast. Su propósito principal es brindar a los Dungeon Masters (DMs) una plataforma centralizada desde la cual puedan administrar campañas, jugadores, personajes, sesiones, inventarios, NPCs, ubicaciones, facciones y recursos multimedia relacionados con la narrativa y operación de la campaña.

La aplicación permitirá que cualquier usuario autenticado pueda crear y administrar sus propias campañas como Dungeon Master o participar como jugador en campañas de otros usuarios. Cada usuario tendrá acceso a un dashboard principal donde podrá visualizar las campañas en las que participa, diferenciando claramente aquellas donde funge como DM y aquellas donde participa únicamente como jugador.

El sistema estará diseñado bajo una arquitectura de permisos y visibilidad, donde el Dungeon Master tendrá control total sobre la información de la campaña, mientras que los jugadores sólo podrán visualizar la información permitida por el sistema de visibilidad configurado por el DM.

La plataforma no pretende automatizar completamente las reglas de D&D 5e en su primera versión, sino funcionar como una herramienta de apoyo operativo y narrativo para campañas, facilitando el control de personajes, recursos, sesiones e información del mundo de juego.

---

# Objetivos del Sistema

El sistema tiene como objetivos principales:

* Centralizar la gestión operativa de campañas de D&D 5e.
* Facilitar al DM el control de personajes, inventarios, sesiones y contenido narrativo.
* Mantener historial y trazabilidad de cambios importantes durante la campaña.
* Proporcionar a los jugadores acceso controlado a la información relevante de sus personajes y de la campaña.
* Permitir la organización de recursos multimedia y narrativos relacionados con la campaña.
* Reducir la dependencia de múltiples herramientas externas, documentos dispersos y notas manuales.

---

# Alcance General del Sistema

El sistema contemplará inicialmente los siguientes dominios funcionales:

* Gestión de usuarios y autenticación.
* Gestión de campañas.
* Gestión de miembros de campaña.
* Gestión de personajes.
* Gestión de inventarios personales y compartidos.
* Gestión de objetos del mundo.
* Gestión de sesiones.
* Gestión de NPCs.
* Gestión de ubicaciones.
* Gestión de facciones.
* Gestión de recursos multimedia.
* Gestión de bitácoras e historiales.
* Sistema de permisos y visibilidad.

---

# Requerimientos Funcionales

# 1. Autenticación y Usuarios

## RF-01

El sistema deberá permitir el registro e inicio de sesión de usuarios. Deberá implementarse estrategias de seguridad al momento de autenticar, tales como middlewares, guards, proteccion según rol, JWT, etc. 

## RF-02

Un usuario autenticado podrá participar en múltiples campañas.

## RF-03

Un usuario podrá actuar como Dungeon Master en unas campañas y como jugador en otras.

---

# 2. Dashboard Principal

## RF-04

Al iniciar sesión, el usuario deberá visualizar un dashboard principal.

## RF-05

El dashboard mostrará:

* campañas donde el usuario es Dungeon Master
* campañas donde el usuario participa como jugador

## RF-06

Cada campaña deberá mostrar información básica:

* nombre
* descripción
* imagen opcional
* rol del usuario dentro de la campaña

## RF-07

Desde el dashboard el usuario podrá acceder al espacio individual de cada campaña.

---

# 3. Campañas

## RF-08

El sistema deberá permitir la creación de campañas.

## RF-09

Cada campaña tendrá un único Dungeon Master activo.

## RF-10

La propiedad de una campaña podrá transferirse a otro usuario.

## RF-11

Cada campaña deberá almacenar:

* nombre
* descripción
* sistema de juego
* estado
* imagen opcional

## RF-12

El sistema de juego será específicamente D&D 5e.

## RF-13

Las campañas podrán tener estados como:

* activa
* pausada
* finalizada

## RF-14

El Dungeon Master podrá agregar jugadores a la campaña.

---

# 4. Miembros y Roles

## RF-15

Cada campaña manejará miembros asociados mediante roles.

## RF-16

Los roles disponibles serán:

* Dungeon Master
* Jugador

## RF-17

El Dungeon Master tendrá acceso completo a toda la información de la campaña.

## RF-18

Los jugadores sólo podrán visualizar información permitida por el sistema de visibilidad.

---

# 5. Personajes

## RF-19

El sistema deberá permitir registrar personajes dentro de una campaña.

## RF-20

Un personaje podrá existir sin estar asignado a un jugador.

## RF-21

Los personajes sin dueño podrán utilizarse posteriormente como:

* personajes jugables
* NPCs
* personajes temporales

## RF-22

Un jugador podrá tener múltiples personajes dentro de una misma campaña.

## RF-23

Cada personaje deberá almacenar al menos:

* nombre
* raza
* clase
* nivel
* experiencia
* HP actual
* HP máximo
* Fuerza
* Destreza
* Constitución
* Inteligencia
* Sabiduría
* Carisma
* notas
* imagen opcional
* estado

## RF-24

Los estados formales del personaje serán:

* activo
* muerto
* retirado
* desaparecido
* NPC temporal

## RF-25

Sólo el Dungeon Master podrá modificar:

* stats
* HP
* XP

## RF-26

El sistema deberá proporcionar acceso rápido para que el Dungeon Master modifique HP y XP durante las sesiones.

---

# 6. Historial y Bitácoras de Personaje

## RF-27

El sistema deberá mantener historial de cambios importantes de personaje.

## RF-28

Se deberá registrar:

* daño recibido
* curación
* cambios de experiencia
* ajustes manuales relevantes

## RF-29

Cada entrada de historial deberá almacenar:

* tipo de cambio
* cantidad
* descripción opcional
* fecha
* usuario responsable

## RF-30

El historial deberá ser visible para el Dungeon Master.

---

# 7. Objetos del Mundo

## RF-31

Todos los objetos utilizables deberán registrarse previamente en un catálogo de objetos del mundo.

## RF-32

Cada objeto deberá contener:

* nombre
* descripción
* tipo
* peso
* apilable sí/no
* infinito sí/no
* cantidad disponible global
* imagen opcional

## RF-33

Los objetos iguales deberán apilarse automáticamente dentro de inventarios.

## RF-34

Los objetos marcados como infinitos no reducirán disponibilidad global al asignarse.

## RF-35

Los objetos limitados sí reducirán disponibilidad global al asignarse a inventarios.

## RF-36

El dinero podrá manejarse como recurso ilimitado.

---

# 8. Inventarios

## RF-37

Cada personaje podrá tener múltiples inventarios personales.

## RF-38

Uno de los inventarios personales deberá marcarse como inventario activo.

## RF-39

El inventario activo representará los objetos que el personaje lleva consigo.

## RF-40

El peso del inventario activo contará para la capacidad de carga del personaje.

## RF-41

La capacidad máxima de carga deberá calcularse y mostrarse visualmente.

## RF-42

El sistema deberá bloquear operaciones que excedan la capacidad máxima permitida.

## RF-43

El sistema deberá permitir múltiples inventarios compartidos dentro de una campaña.

## RF-44

Los inventarios compartidos también deberán tener límite de peso/capacidad.

## RF-45

El Dungeon Master podrá habilitar permisos de movimiento sobre inventarios específicos.

## RF-46

Los jugadores podrán mover objetos únicamente entre inventarios autorizados.

## RF-47

Los jugadores no podrán alterar cantidades manualmente.

## RF-48

Los movimientos de objetos deberán:

* restar cantidad del inventario origen
* sumar cantidad al inventario destino

## RF-49

Si el objeto ya existe en el inventario destino:

* las cantidades deberán consolidarse automáticamente

## RF-50

Todos los movimientos deberán validar disponibilidad y peso antes de ejecutarse.

---

# 9. Sesiones

## RF-51

El sistema deberá permitir planear sesiones de juego.

## RF-52

Cada sesión deberá almacenar:

* título
* fecha planeada
* estado
* notas privadas
* notas públicas

## RF-53

Los estados posibles de sesión serán:

* borrador
* planeada
* en curso
* finalizada
* cancelada

## RF-54

Sólo podrá existir una sesión en curso por campaña al mismo tiempo.

## RF-55

Durante una sesión en curso, el Dungeon Master podrá generar anotaciones en vivo.

## RF-56

Las anotaciones en vivo deberán almacenarse como entradas independientes tipo bitácora.

## RF-57

Las sesiones podrán relacionarse con:

* NPCs
* ubicaciones
* recursos multimedia

---

# 10. NPCs

## RF-58

El sistema deberá permitir registrar NPCs por campaña.

## RF-59

Cada NPC deberá permitir:

* nombre
* descripción
* imagen opcional
* afiliación opcional
* ubicación opcional
* estado de visibilidad

---

# 11. Ubicaciones

## RF-60

El sistema deberá permitir registrar ubicaciones dentro de una campaña.

## RF-61

Cada ubicación deberá permitir:

* nombre
* descripción
* imagen opcional
* estado de visibilidad

---

# 12. Facciones

## RF-62

El sistema deberá permitir registrar facciones.

## RF-63

Cada facción deberá permitir:

* nombre
* descripción
* imagen opcional
* estado de visibilidad

---

# 13. Recursos Multimedia

## RF-64

El sistema deberá permitir almacenar recursos multimedia asociados a campañas y sesiones.

## RF-65

Los recursos podrán ser:

* archivos subidos
* enlaces externos

## RF-66

Los tipos soportados serán:

* imágenes
* audios
* videos

## RF-67

Los recursos podrán relacionarse con:

* campañas
* sesiones
* NPCs
* ubicaciones
* facciones

---

# 14. Visibilidad y Permisos

## RF-68

El sistema deberá manejar niveles de visibilidad para entidades relevantes.

## RF-69

Los niveles oficiales de visibilidad del MVP serán:

* sólo DM
* dueño del personaje
* jugadores de la campaña

## RF-70

La visibilidad deberá aplicarse al menos sobre:

* personajes
* sesiones
* NPCs
* ubicaciones
* facciones
* recursos multimedia

---

# Reglas de Negocio

## RB-01

Una campaña sólo puede tener un Dungeon Master activo.

## RB-02

La propiedad de la campaña puede transferirse.

## RB-03

Un personaje puede existir sin jugador asignado.

## RB-04

Un jugador puede tener múltiples personajes dentro de una campaña.

## RB-05

Sólo el Dungeon Master puede modificar HP, XP y stats.

## RB-06

Todo cambio importante de personaje debe quedar registrado en historial.

## RB-07

Todos los objetos utilizados en inventarios deben existir previamente en el catálogo de objetos.

## RB-08

Los objetos iguales deben apilarse automáticamente.

## RB-09

Los objetos infinitos no consumen stock global.

## RB-10

Los objetos limitados sí consumen stock global.

## RB-11

Un personaje puede tener múltiples inventarios personales, pero sólo uno activo.

## RB-12

El exceso de peso bloquea movimientos o asignaciones.

## RB-13

Los jugadores sólo pueden mover objetos entre inventarios autorizados.

## RB-14

Sólo puede existir una sesión en curso por campaña.

## RB-15

Las anotaciones de sesión deben almacenarse como bitácora.

## RB-16

La visibilidad debe respetarse según el nivel configurado en cada entidad.
