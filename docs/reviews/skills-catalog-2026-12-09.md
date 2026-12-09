# Revisión del catálogo de skills de Lighthouse

Revisión del 9 de diciembre de 2026, corregida con la distinción entre comandos y skills y el requisito de una release con migración para adopters. Recomiendo sustituir las cinco referencias externas de método por skills de `juangcarmona/skills`, conservar la interfaz y los contratos de los comandos de Lighthouse y recomponer las skills que estos utilizan. Las tres sustituciones principales son `writing-for-agents` por `write-for-llms`, Humanizer por `write-like-human` y Ponytail por `write-maintainable-code`. La preparación del repositorio debe aplicar `prepare-repo-for-ai` con el contexto y la estructura que Lighthouse aporta.

Este informe propone el cambio; no modifica la selección de skills, los paquetes, las integraciones ni los adopters.

## Alcance y fuentes

La referencia de Lighthouse es [main en `444fcaf8`](https://github.com/juangcarmona/lighthouse/tree/444fcaf8664db6bb1637f8579b4da8948d751be7), cuyo manifiesto SDLC declara `0.31.0`. Esa versión de fuente no demuestra publicación en npm ni adopción. El checkout original estaba en `9ad3fc5b` y contenía trabajo en curso; el informe se prepara en un worktree separado.

El catálogo publicado revisado es [skills v0.2.0, `ce55a1b5`](https://github.com/juangcarmona/skills/tree/ce55a1b51f047705e2c2c50b0bc8ca7a534be741). Incluye 18 skills, 33 referencias Markdown, 18 licencias y un comprobador Python opcional: 70 archivos y 218.035 bytes. Se leyeron los 18 entrypoints y las 33 referencias; sus bytes coinciden con los hashes Git del inventario y sus enlaces locales apuntan a recursos existentes. El comprobador se inspeccionó como fuente, sin ejecutarlo.

Durante la revisión se comprobó también [main de skills en `9e712556`](https://github.com/juangcarmona/skills/tree/9e712556cf157527961038f8962f81e909df1c44), dos commits por delante de la release. Mantiene las 18 skills y añade una aclaración de autorización en `design-architecture` 0.1.3, todavía sin publicar.

La página de [Skills.sh](https://www.skills.sh/juangcarmona/skills) contiene las 18 entradas. Se consultaron sus 18 endpoints de auditorías existentes el 9 de diciembre a las 07:33 CET; no se solicitaron nuevos análisis. También se revisaron la política de audiencia, los contratos de las 31 skills versionadas de Lighthouse, la generación y actualización del CLI y los informes de evaluación relevantes. No se ejecutaron modelos ni se calificó la activación de skills en hosts nativos.

## Qué tiene Lighthouse actualmente

El [registro de fuentes](../../src/packages/sdlc/skills/audience-guidance/sources.json) fija cuatro referencias externas: Plain English, Humanizer, Writing for Agents de Matt Pocock y Taste de Leonxlnx. Ponytail se exige por nombre en [AGENTS.md](../../AGENTS.md), sin una entrada equivalente en ese registro.

La [política de audiencia](../../src/packages/sdlc/skills/audience-guidance/SKILL.md) ya ofrece revisiones manuales empaquetadas cuando el helper fijado no está disponible. Los workers pueden trabajar sin instalaciones personales ni acceso de red. Por tanto, cambiar únicamente AGENTS.md dejaría las instrucciones distribuidas siguiendo el método anterior.

Se recuperaron las revisiones fijadas de Humanizer, Writing for Agents y Taste y se verificaron sus SHA-256 contra el registro. El pin de Plain English devolvió HTTP 404 con la conexión disponible; se evaluó su función en Lighthouse y su respaldo empaquetado. No se atribuye una comparación completa a su fuente original inaccesible.

Las 31 skills versionadas se reparten entre 20 de Lighthouse y 11 de proveedores. Los perfiles se proyectan según la selección del adopter; las skills SDLC se distribuyen en su paquete. La presencia en el repositorio fuente no implica que todas se instalen en cada proyecto.

## Las cinco sustituciones

| Referencia actual | Propuesta | Razón y condición |
| --- | --- | --- |
| Writing for Agents | `write-for-llms`, con `prepare-repo-for-ai` para estructura y alcance | La primera prioriza fidelidad semántica, modalidad, condiciones y terminología; la segunda organiza instrucciones y referencias. La autoría de skills conserva validación de formato y condiciones explícitas de activación. |
| Humanizer | `write-like-human` | Trabaja voz, continuidad y significado sin convertir los patrones de estilo en prohibiciones universales. Devuelve el artefacto solicitado sin exigir borrador y crítica intermedios. |
| Plain English | `write-like-human` | Ya cubre audiencia, verbos concretos, información relevante y eliminación de repetición. Puede reunir las dos pasadas actuales de prosa humana en una revisión editorial con comparación final. |
| Ponytail | `write-maintainable-code` | Mantiene reutilización y alcance mínimo, y explicita compatibilidad contractual antes de sustituir comportamiento. Para decisiones de diseño y arquitectura se seleccionan sus skills específicas. |
| Taste | `design-interfaces` | Cubre tareas, estados, accesibilidad y plataformas web, iOS/iPadOS y Android respetando el sistema existente. Sigue subordinada al contrato UI y a la evidencia visual de Lighthouse. |

La sustitución de Writing for Agents exige especial cuidado. Su [fuente fijada](https://github.com/mattpocock/skills/blob/5863806dd4e15c63174bee4e7515a4256792ecfa/skills/productivity/writing-for-agents/SKILL.md) desarrolla jerarquía, referencias condicionales y criterios de terminación; su archivo de mecánica añade decisiones de invocación. `write-for-llms` mejora el texto y su precisión, pero no ofrece por sí sola todo ese trabajo estructural. Hay que conservar triggers, propiedad, secuencia y terminación observables en las instrucciones y probar su selección. Las extensiones de un host concreto no deben convertirse en reglas universales de Lighthouse.

La ventaja editorial propuesta también es específica. La [revisión de Humanizer fijada por Lighthouse](https://github.com/blader/humanizer/blob/b48c832f0f809c1b5658edbb838c2521b72f2413/SKILL.md) contiene reglas más rígidas de puntuación y patrones. `write-like-human` permite decisiones deliberadas del autor y exige comparar significado en ambas direcciones. Esto justifica su encaje como política editorial; no demuestra una preferencia humana medida frente a Humanizer.

## Evaluación de las 18 skills propias

Las versiones de esta tabla corresponden a v0.2.0. «Base» significa método recomendado para el tipo de tarea indicado; ninguna fila exige ejecutar todas las skills en cada cambio. Las recomendaciones de instalación personal del catálogo son orientativas: Lighthouse necesita una selección reproducible por proyecto y por worker.

| Skill y versión | Recomendación | Uso concreto y límite |
| --- | --- | --- |
| [write-for-llms 0.1.2](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/write-for-llms/SKILL.md) | Base para instrucciones | Prompts, requisitos, skills y handoffs. Conserva obligaciones, negaciones, incertidumbre y literales. Sus objetivos de longitud son heurísticas; el script no prueba equivalencia semántica ni debe convertirse en un gate de calidad literaria. |
| [write-like-human 0.1.2](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/write-like-human/SKILL.md) | Base para prosa humana | Issues, PRs, propuestas, informes y documentación explicativa. Mantiene idioma, voz y evidencia sin inventar experiencias o actores. En documentos mixtos se aplica a la explicación; las instrucciones y normas conservan su revisión técnica. |
| [write-maintainable-code 0.1.2](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/write-maintainable-code/SKILL.md) | Base para implementación | Cambios completos con callers, errores, configuración y pruebas relevantes. La corrección contractual precede a la brevedad. Conserva los checks obligatorios de cada perfil; no concede permiso para publicar o fusionar. |
| [prepare-repo-for-ai 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/prepare-repo-for-ai/SKILL.md) | Preparación del repositorio en contexto Lighthouse | Aplica el método genérico a la estructura, autoridades, perfiles y comandos declarados por Lighthouse. Organiza AGENTS.md, referencias y adapters hacia esas fuentes; preserva archivos gestionados y comprueba qué carga el host real. La composición con `lighthouse-init` y las herramientas de proveedores se define en el harness. |
| [analyze-problem 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/analyze-problem/SKILL.md) | Refinamiento cuando hay incertidumbre | Separa síntoma, evidencia, objetivo y mecanismo propuesto. Recupera hechos antes de preguntar y continúa trabajo independiente. Complementa triage/refine; no sustituye sus registros, estimaciones o gates. |
| [design-software 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/design-software/SKILL.md) | Diseño local condicionado | Responsabilidades, invariantes, errores, atomicidad y colaboración. SOLID, GRASP y DRY se aplican según el problema. No necesita activarse para cada corrección ni producir una arquitectura nueva. |
| [design-architecture 0.1.2](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/design-architecture/SKILL.md) | Diseño de sistema; seleccionar la aclaración 0.1.3 | Fronteras, runtime, despliegue, alternativas y migración. Detecta ArcShape y respeta su layout. Conviene integrar la aclaración de alcance de autorización de main en la versión elegida antes de incorporarla al baseline. |
| [design-interfaces 0.1.0](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/design-interfaces/SKILL.md) | Interfaces y perfiles visuales | Diseño y revisión con estados, contenido real y convenciones de plataforma. Complementa tokens, perfiles y capturas. Su cobertura declarada todavía necesita evaluación de resultados renderizados y comportamiento nativo. |
| [create-pr 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/create-pr/SKILL.md) | Preparación de PRs | Verifica repositorio, base, head, diff y PR existente; redacta una descripción proporcional con evidencia. Dentro de un worker prepara el resultado: el publicador de Lighthouse conserva las credenciales y los efectos remotos. |
| [review-pr 0.1.2](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/review-pr/SKILL.md) | Revisión previa a integración | Hallazgos con trigger, ubicación e impacto; distingue sugerencias e insuficiencia de evidencia. Puede aportar el método al revisor independiente. La skill no crea aislamiento, otro modelo ni aprobación. |
| [review-code-security 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/review-code-security/SKILL.md) | Cambios en fronteras de confianza | Sigue entradas hasta operaciones sensibles, ownership y tenants. Incluye perfiles .NET y JS/TS y exige evidencia. Para otros stacks consulta fuentes oficiales; no promete cobertura de escáner ni certificación de seguridad. |
| [propose-code-security-guardrails 0.1.2](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/propose-code-security-guardrails/SKILL.md) | Adopción o prevención de recurrencia | Convierte riesgos en reglas, tests, evidencia y excepciones con responsable. Separa corrección de un defecto y prevención. Un control propuesto o configurado todavía necesita ejecución y comprobación de enforcement. |
| [plan-quality 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/plan-quality/SKILL.md) | Planificación proporcional | Relaciona riesgos, aceptación, Done y evidencias; conserva mínimos existentes y evita umbrales inventados. Encaja en propose/implement sin duplicar la política de verificación del producto. |
| [verify-change 0.1.0](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/verify-change/SKILL.md) | Verificación de candidatos | Vincula requisitos, revisión y resultados a la revisión exacta. Busca tests que copian el error y resultados obsoletos. Complementa verificadores deterministas, pruebas de journeys y revisión independiente. |
| [refine-backlog 0.1.0](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/refine-backlog/SKILL.md) | Backlog amplio y descomposición | Reconcilia duplicados y dependencias y propone slices verificables. No inventa prioridades ni sustituye el umbral y contrato de descomposición ya definidos por Lighthouse. |
| [assess-readiness 0.1.0](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/assess-readiness/SKILL.md) | Evaluación contextual de preparación | Distingue preparación para investigar, diseñar o implementar. Evita bloquear trabajo pequeño por ceremonias ajenas. El Ready normativo y la autorización del host siguen teniendo sus propios contratos. |
| [manage-product 0.1.1](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/manage-product/SKILL.md) | Discovery, prioridades y estrategia | Conecta outcomes, evidencia y ProductShape. Usa su versión instalada y deriva a sus operaciones. Aporta razonamiento de producto; las skills gestionadas siguen gobernando autoría, recovery, cambios y citas. |
| [improve-process 0.1.0](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/skills/improve-process/SKILL.md) | Aprendizaje posterior | Propone una mejora pequeña desde fricción observada y admite que ninguna sea necesaria. Encaja en review y process-guards; no instala hooks ni modifica políticas por iniciativa de una retrospectiva. |

Las aportaciones más valiosas después de las tres sustituciones iniciales son `design-software`, `review-pr`, `plan-quality` y `verify-change`: cubren decisiones y evaluación técnica que el criterio de mínimo diff de Ponytail deja menos desarrollado. Las dos skills de seguridad añaden especialización útil para los perfiles .NET y JS/TS. `design-interfaces` amplía la cobertura a productos nativos sin imponer las convenciones de una landing web.

## Comandos y composición de skills

La comparación anterior entre `review-pr` y «la etapa `/review`» mezclaba niveles. `/lighthouse:review` es un comando público; `review` también identifica una etapa del ciclo; `lighthouse-sdlc-review` es una skill que implementa actualmente su trabajo. `review-pr` es otra skill reutilizable. El nombre parecido no establece una equivalencia ni impide que un comando componga varias skills.

| Elemento | Responsabilidad |
| --- | --- |
| Comando | Wrapper invocable por la persona o el host: recibe la petición y la dirige a una o varias skills u operaciones. Sus aliases ofrecen otra forma de llegar a la misma capacidad. |
| Skill | Instrucciones reutilizables para realizar un trabajo. Puede aportar un método específico o componer otros métodos con contexto de Lighthouse. |
| Contrato del ciclo y host | Define entradas, salidas, gates, autoridad, validación y efectos permitidos. Sigue aplicándose a la composición elegida por el comando. |

El [comando de review actual](../../src/packages/sdlc/commands/review.md) llama a [la skill `lighthouse-sdlc-review`](../../src/packages/sdlc/skills/review/SKILL.md). Ese wrapper puede conservar su interfaz mientras cambia la composición interna. El [metacomando `ff`](../../src/packages/sdlc/meta-commands/ff.md) muestra además una entrada que dirige una composición acotada del ciclo. No hay que imponer una relación de uno a uno entre comandos y skills.

| Comando público existente | Composición propuesta, según el trabajo |
| --- | --- |
| `/lighthouse:init`, alias `/lh:init` | Preparación Lighthouse con `lighthouse-init`, `prepare-repo-for-ai`, catálogo de perfiles y operaciones autorizadas de los proveedores. |
| `/lighthouse:refine` | Contexto y contrato de refinamiento de Lighthouse con `analyze-problem`, `refine-backlog` y `assess-readiness` cuando sean pertinentes. |
| `/lighthouse:implement`, alias `/lh:impl` | Contexto y contrato de implementación con `write-maintainable-code`, `verify-change`, `create-pr` y revisión del texto o interfaz que cambie. |
| `/lighthouse:review` | Contexto de cierre de entrega con `improve-process`, comprobación de la evidencia necesaria y `write-like-human` para el resultado. |

`review-pr` se selecciona cuando el trabajo requiera evaluar un candidato de PR, incluso dentro de una composición más amplia si procede. La intención y el contrato de cada comando determinan sus skills. La propuesta no exige crear un comando por cada una de las 18 skills.

### Responsabilidades de las doce skills actuales del paquete SDLC

Esta tabla identifica las skills por su directorio empaquetado. Describe responsabilidades que deben cubrir las nuevas composiciones; sus archivos pueden simplificarse, recomponerse o retirarse cuando las skills propias cubran su función. Conservar los comandos y sus contratos no obliga a conservar intactas las doce implementaciones actuales.

| Skill o directorio actual | Decisión propuesta |
| --- | --- |
| `triage` | Mantener admisión, clasificación, estimación y salida `triaged`; usar análisis del problema cuando lo necesite. |
| `refine` | Mantener Ready, contrato de estimación y descomposición; incorporar análisis, backlog y readiness según la tarea. |
| `propose` | Mantener artefactos OpenSpec y gate Planned; seleccionar diseño local, arquitectura, interfaces y plan de calidad por impacto. |
| `implement` | Mantener alcance, command slot, receipts y envelope; emplear código mantenible, verificación y preparación de PR. |
| `integrate` | Mantener bindings, checks, sincronización y autoridad del publicador; consumir la revisión técnica y la evidencia del candidato. |
| `review` | Mantener cierre posterior a integración, clasificación y retrospectiva; apoyar el aprendizaje con `improve-process`. |
| `product-change` | Mantener admisión del host, límites de archivos y validación ProductShape; `manage-product` aporta contexto, sin reemplazar el protocolo. |
| `independent-review` | Mantener ejecución separada, fuente de solo lectura y binding exacto; integrar `review-pr` y `verify-change` como método. |
| `browser-e2e` | Mantener Playwright, journeys y esquema de evidencia; `verify-change` ayuda a elegir y juzgar comprobaciones. |
| `visual-evidence` | Mantener capturas, procedencia, identidad del candidato, publicación y aceptación; `design-interfaces` aporta criterio de diseño. |
| `concise-results` | Mantener el contrato de `effect.body` breve y el detalle en `result.output`; aplicar `write-like-human` dentro de ese formato. |
| `audience-guidance` | Convertirla en el punto compartido de selección de métodos propios y comparación final, actualizando fuentes y respaldos. |

Los [contratos SDLC](../../src/packages/sdlc/README.md) conservan gates, esquemas, autoridad y pruebas exigidas aunque cambien las skills seleccionadas por sus comandos. La revisión de un candidato y el aprendizaje de una entrega integrada siguen siendo funciones explícitas en las composiciones que las necesiten.

### Inicialización, perfiles y proveedores

| Superficie actual | Decisión propuesta |
| --- | --- |
| `lighthouse-init` | Evolucionar la preparación Lighthouse componiendo el método de `prepare-repo-for-ai` con el catálogo, las autoridades y los perfiles. El CLI conserva la validación del plan y las operaciones deterministas de instalación. |
| `lighthouse-ui-design` | Mantener `DESIGN.md`, roles `--lh-*` y verificación del perfil; complementarlo con `design-interfaces`. |
| Perfiles `lighthouse-dotnet`, `lighthouse-react-web`, `lighthouse-web-bff`, `lighthouse-pwa`, `lighthouse-mobile-expo`, `lighthouse-mobile-maui` | Mantener los seis. Contienen decisiones concretas de estructura, identidad, sesiones, estado y evidencia nativa que las skills genéricas no proporcionan. |
| ProductShape: `define-product`, `explore-product`, `recover-product`, `analyze-product-change`, `refine-product`, `audit-product-model`, `bind-consumers` | Mantener las siete bajo propiedad de ProductShape. `manage-product` orienta el razonamiento y selecciona sus operaciones vigentes. |
| ArcShape: `arc-architecture`, `arc-adr`, `arc-c4`, `arc-docs-sync` | Mantener las cuatro bajo propiedad de ArcShape. `design-architecture` diseña y compara; ArcShape conserva documentación, evidencia, decisiones y publicación. |

Hay referencias residuales al workflow compartido `adr` en `arc-adr` y a `architecture-docs` en `arc-architecture`. La prohibición del propietario sobre el toolkit retirado prevalece. Si procede limpiarlas, el cambio debe hacerse en ArcShape y regenerarse por su herramienta; este informe no sigue esas referencias ni propone restaurarlas. No hay que editar las proyecciones a mano ni sustituirlas por copias renombradas.

## Preparar el repositorio para IA dentro de Lighthouse

`prepare-repo-for-ai` ya ofrece un método genérico para inspeccionar instrucciones, organizar su alcance y conectar fuentes canónicas. Su aplicación en Lighthouse debe recibir el conocimiento del baseline, para que el resultado oriente al agente por la estructura y las herramientas del proyecto.

| Contexto aportado por Lighthouse | Resultado esperado de la preparación |
| --- | --- |
| Límites `src/`, `docs/`, `infra/` y `scripts/` | Explicar dónde trabajar y qué excepciones existen, preservando la estructura adoptada y las convenciones del proyecto. |
| Producto gobernado por ProductShape | Dirigir al modelo y a los cambios en su raíz configurada; en este repositorio es `docs/product/`. Usar sus operaciones y templates gestionados. |
| Arquitectura gobernada por ArcShape | Dirigir a la documentación y decisiones en su layout canónico; aquí la autoridad declarada usa `docs/architecture/`. Preservar convenciones existentes y referencias a decisiones. |
| Perfiles seleccionados | Añadir las instrucciones de stack y, cuando corresponda, el diseño proyectado en `docs/design/DESIGN.md`, con sus verificadores. |
| Harness, comandos y skills instalados | Generar o actualizar los puntos de entrada y sus referencias a la composición vigente, con versiones y propietarios visibles. |
| Herramientas, scripts y CI reales | Documentar los comandos de preparación y comprobación que existen y distinguir los verificados de los pendientes. |

El resultado sería un repositorio preparado para trabajar con IA bajo Lighthouse: AGENTS.md y las instrucciones de alcance necesarias, referencias correctas a producto y arquitectura, comandos conectados a las skills elegidas y checks de preparación. La skill genérica sigue siendo reutilizable; Lighthouse aporta esta configuración y composición desde su propio paquete.

En un repositorio nuevo, esa preparación acompaña a la instalación del baseline. En uno existente, audita y reconcilia las instrucciones antes de cambiarlas. Crear o actualizar las autoridades pasa por los CLIs de ProductShape y ArcShape; la preparación enlaza sus documentos y capacidades sin reconstruirlos ni sobrescribir sus archivos gestionados.

## Qué demuestra la evidencia publicada

El [piloto contractual](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/evals/experiments/2026-12-08-contract-first/report.md) conserva 36 respuestas. En sus comparaciones emparejadas, las recetas propias pasan 11 de 12 gates frente a 9 de 12 de las recetas Ponytail correspondientes. Dos diferencias materiales con Terra afectan a propiedades propias de arrays y a declarar listo un cambio cuyas pruebas requeridas no se ejecutaron. El informe también conserva un fallo de formato y un hueco en el oráculo: los resultados permiten defender esas mejoras concretas, con una muestra pequeña y casos de desarrollo.

El [piloto editorial](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/evals/experiments/2026-12-09-editorial-clarity/report.md) compara versiones de `write-like-human`, con 32 revisiones: una mejora, catorce empates y un caso inconcluyente entre 16 pares. No compara Humanizer. Conserva además un fallo de invención de actor, por lo que la revisión de fidelidad sigue siendo necesaria.

La [verificación de la release](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/evals/results/release-v0.2.0.md) documenta formato, regresiones, corpus, empaquetado e instalación temporal. `design-interfaces` sigue sin evidencia conductual de una interfaz renderizada o de una prueba nativa. Instalar recursos completos, observar activación y obtener buen comportamiento son comprobaciones separadas.

La recomendación de adopción se apoya en el contenido, encaje y control del catálogo. No hay una demostración general de superioridad, ahorro de tokens o mejora de todas las entregas. Tampoco se necesita prometerla para elegir un método propio que conserva los contratos exigidos.

## Auditorías de Skills.sh y diferencia entre release y main

La consulta de las 18 APIs devolvió 48 resultados de 54 posibles: Agent Trust Hub, 16 passes; Socket, 16 passes; Snyk, cinco passes, diez warnings y un fail. Faltan seis resultados. `verify-change` no tiene resultados de esos proveedores; `refine-backlog` tiene solo Socket; `plan-quality` carece de Socket. Dos análisis de `write-for-llms` están fechados el 2 de diciembre. Las APIs no proporcionan un commit analizado que permita vincular sus badges al bundle elegido.

El fail de Snyk corresponde a `design-architecture`, con etiqueta Critical. El [informe de revisión del catálogo](https://github.com/juangcarmona/skills/blob/9e712556cf157527961038f8962f81e909df1c44/docs/reviews/skills-sh-2026-12-09.md) identifica la ambigüedad sobre reutilizar autorización previa al instalar capacidades gestionadas. La [aclaración 0.1.3](https://github.com/juangcarmona/skills/blob/9e712556cf157527961038f8962f81e909df1c44/skills/design-architecture/references/arcshape.md) limita esa autorización al proyecto, pasos y capacidades cubiertos: instalar o inicializar el CLI no autoriza por sí solo integraciones adicionales. Se recomienda incluir esa aclaración en el snapshot seleccionado. No se ha observado un nuevo resultado del proveedor sobre ella.

Los warnings sobre leer contenido externo o modificar el proyecto requieren evaluar capacidades y límites. No justifican quitar la lectura de código a una skill de revisión ni añadir confirmaciones repetidas a acciones ya autorizadas. Mantener el alcance, comprobar las instrucciones reales y probar casos adversarios aporta más que perseguir un badge aislado.

## Distribución y upgrade propuestos

Esta dirección requiere una nueva release de Lighthouse con una migración pequeña para adopters que retire lo antiguo e instale lo nuevo. La release debe incluir el catálogo seleccionado, las composiciones de skills detrás de los comandos y el script de upgrade, además de la documentación. La migración forma parte del cambio propuesto.

La [ruta actual del CLI](../../src/packages/cli/src/lighthouse.mjs) gestiona proyecciones concretas, versiones SDLC y hashes de propiedad. El plan recorre los archivos esperados por la nueva versión y la aplicación procesa acciones de añadir, actualizar o registrar; no retira genéricamente archivos que desaparecen del catálogo. La migración de skills necesita identificar expresamente esos recursos antiguos y eliminarlos cuando pertenecen a la instalación gestionada. El [catálogo de capabilities](../../src/packages/sdlc/capabilities.json) actual ofrece labels y el perfil GitHub; no hace falta convertirlo en un gestor genérico de paquetes para resolver esta sustitución acotada.

Recomiendo empezar con distribución reproducible dentro del paquete SDLC: un snapshot completo de las skills elegidas desde el repositorio de skills, con commit, versión individual, hashes y licencias. El objetivo es tener disponibles las 18, con tres métodos base por tipo de artefacto y lectura del resto según la tarea. Disponibilidad no exige cargar todo el catálogo en cada ejecución. Un proceso de sincronización comprueba los recursos; las modificaciones del método se hacen en su repositorio propietario. La política de Lighthouse mantiene las condiciones de uso y sus contratos de entrega. Los workers leen los archivos del harness sin descargar herramientas durante la ejecución.

Para agentes interactivos, la [instalación oficial del catálogo](https://github.com/juangcarmona/skills/blob/ce55a1b51f047705e2c2c50b0bc8ca7a534be741/docs/installation.md) permite seleccionar release, skill y agente. Lighthouse debe integrar esa instalación o proyectar los mismos recursos completos con propiedad registrada, según la superficie elegida. El upgrade debe manejar las copias gestionadas del proyecto y las referencias de sus comandos. La disponibilidad del catálogo y la lectura de cada método se resuelven según la tarea.

### Release y script de migración

Se deben versionar conjuntamente el CLI y el paquete SDLC afectados, actualizando su relación de dependencias. El paquete UI cambia de versión si se modifica una proyección que le pertenece. El número concreto de release se determina al integrar el cambio contra la versión de destino; los pins de skills quedan fijados en esa release.

Propongo un módulo de migración versionado dentro del paquete CLI, invocado desde la ruta existente `lighthouse upgrade`. Así el adopter obtiene un script pequeño con un inventario explícito de versiones, sustituciones y archivos, reutilizando el plan, los hashes y la recuperación existentes. No se necesita un comando nuevo por skill ni un framework de instalación independiente.

| Paso de la migración | Efecto concreto |
| --- | --- |
| Identificar origen y destino | Leer versiones, agentes seleccionados, propiedad y personalizaciones; preparar el inventario exacto de recursos antiguos y nuevos. Un recurso antiguo ausente se registra como ya ausente. |
| Preparar los recursos nuevos | Resolver el artefacto fijado y verificar entrypoints, referencias, scripts necesarios, licencias y hashes antes de sustituir la instalación activa. |
| Sustituir la instalación | Retirar las copias antiguas gestionadas que se reemplazan e instalar los recursos nuevos; conservar copia de recuperación de los archivos y lockfiles que se modifiquen. |
| Reconectar los comandos | Actualizar wrappers, composiciones y puntos de entrada, incluyendo las proyecciones y registros de propiedad afectados. Retirar las referencias activas al método anterior. |
| Comprobar el resultado | Verificar recursos y enlaces, ejecución de los checks aplicables y ausencia de referencias o copias obsoletas que sigan seleccionándose dentro del alcance gestionado. |
| Cerrar o recuperar | Registrar la migración completada solo tras verificarla; restaurar los archivos afectados si falla. Una segunda ejecución sobre el resultado correcto no produce cambios. |

El inventario debe distinguir referencias a helpers de copias realmente instaladas. Lighthouse hoy empaqueta respaldos y referencias; no se puede asumir que cada adopter tenga carpetas de todos esos helpers. Una copia personalizada o sin propiedad demostrada requiere conciliación antes de retirarla. Las instalaciones personales quedan fuera del borrado del proyecto; si generan una colisión de selección en el host, se informa y se resuelve esa selección antes de declarar completada la adopción en esa superficie. Los symlinks se tratan como tales sin borrar destinos ajenos.

El resultado esperado del script es una instalación actualizada con los recursos gestionados antiguos retirados, los nuevos disponibles y los comandos usando la nueva composición. No basta con actualizar la versión o dejar ambas instalaciones activas. La migración del harness de workers actualiza además su paquete o pin de fuente; su entorno desechable recibe el bundle nuevo desde esa distribución.

La migración completa tiene estas partes:

1. Elaborar el Product Change con sustituciones, composición detrás de los comandos, preparación del repositorio y requisitos del upgrade.
2. Elegir un snapshot publicado o un commit revisado, incluyendo la aclaración de arquitectura, y registrar procedencia y recursos completos.
3. Actualizar AGENTS.md, `audience-guidance`, `sources.json`, guía SDLC y referencias a los helpers anteriores. Conservar los respaldos offline o sustituirlos por recursos propios empaquetados con un resultado explícito si faltan.
4. Recomponer los métodos detrás de los comandos y verificar sus contratos. Preservar el publicador confiable: `create-pr` y `review-pr` no reciben credenciales ni efectos remotos por estar disponibles.
5. Implementar la migración pequeña con instalación y retirada explícitas, conectada al upgrade existente. Verificar propiedad, personalizaciones, recuperación e idempotencia.
6. Publicar la nueva release coordinada con el script y verificar los tarballs. Actualizar después el paquete o pin del harness de cada adopter; revisar los workflows que fijan otra fuente. Una actualización de npm aislada no demuestra que un worker con pin antiguo haya cambiado.
7. Calificar al menos una instalación interactiva y un worker mediante sus rutas autorizadas, con la revisión y los límites de consumo acordados para esas ejecuciones. Publicación, instalación, activación y aceptación quedan registradas por separado.

## Validación necesaria para implementar la propuesta

El cambio de implementación debe actualizar [las pruebas de audiencia](../../src/tests/audience-guidance.test.mjs), que hoy fijan los nombres y orden anteriores, y los checks de paquete, links, generación y upgrade afectados. Deben comprobarse recursos completos, funcionamiento offline, colisiones y preservación de copias personalizadas. La migración necesita casos de instalación antigua completa y parcial, retirada efectiva de recursos obsoletos, segunda ejecución sin cambios y recuperación ante un fallo durante la sustitución. Los identificadores y anchors antiguos que consuman otros documentos necesitan migración o compatibilidad explícita.

La evaluación de comportamiento debe incluir selección correcta y casos cercanos que no activen una skill, fidelidad de requisitos e idioma, reutilización con contratos distintos, verificación ausente y respeto a las autoridades. En UI debe añadir revisión renderizada en las apariencias y tamaños aplicables, teclado y flujos reales. Una prueba estructural que encuentre el nuevo nombre no demuestra que el agente haya leído o seguido el método.

Se deben ejecutar `npm run verify` y los checks de consumidor afectados. Los checks .NET y visuales se aplican cuando cambien sus perfiles o resultados. Las llamadas a modelos y la operación de infraestructura requieren sus propios límites; este informe no ejecuta esas pruebas ni cambia las pausas de los operadores.

El cambio de implementación recomendado reúne las cinco sustituciones, la composición de métodos propios detrás de los comandos, la preparación del repositorio en contexto Lighthouse y una nueva release con su script de migración. Los contratos de ciclo y la propiedad de perfiles y proveedores se conservan; las skills propias del harness pueden reorganizarse para realizar ese trabajo con los nuevos métodos. Cualquier ampliación de permisos, gates o runtime se presenta como una decisión adicional.
