-- =============================================================================
-- Checklist template: ni-medico_drittstaat.json
-- =============================================================================
-- Made by "npm run checklist-sql" from content/checklists/ni-medico_drittstaat.json.
-- Don't edit this file by hand: change the JSON and run the script again.
--
-- Paste this whole file into Supabase's SQL Editor and press "Run"
-- (after migration 7). See supabase/README.md, "Load a checklist template".
--
-- Safe to run again. Everything runs in one transaction: if any line fails,
-- nothing is changed.
--   - the template row (blocks, cover, cards) is added or replaced
--   - a step whose code already exists is updated in place, so ticks stay
--   - a new step is added
--   - a step of this Bundesland + route that came from a template
--     (source_code filled in) but is missing from the JSON gets
--     archived = true. Nothing is deleted. Items without a source_code are
--     never touched.
-- =============================================================================

begin;

-- A backslash in a text is just a backslash.
set local standard_conforming_strings = on;

-- Stop with a clear message if migration 7 isn't applied yet.
do $check$
begin
  if to_regclass('public.checklist_templates') is null
     or not exists (select 1 from public.routes where code = 'medico_drittstaat') then
    raise exception 'Apply migration 7 first (the table checklist_templates or the route is missing).';
  end if;
end
$check$;

-- 1. The template: block titles, cover texts and info cards
insert into public.checklist_templates (state, route, title, rules_label, generated_on, cover, blocks, cards)
values (
  'ni',
  'medico_drittstaat',
  'Expediente Niedersachsen · Médico · título de fuera de la UE (Drittstaat)',
  'Reforma del 01/11/2026 (solicitudes desde el 01/11/2026)',
  '2026-12-15'::date,
  '{"eyebrow":"Medical Network LATAM","titulo":"Expediente de {nombre}","subtitulo":"{perfil} · Los papeles que pide NiZzA (Niedersächsischer Zweckverband zur Approbationserteilung), con las reglas nuevas del 01/11/2026.","barra_de_avance":{"titulo":"Mi avance hacia la Approbation","hitos":["Papeles","Traducciones","Formularios","Entrega","Exámenes"]},"metricas":["Ahora mismo","Avance del expediente","Hasta entregar la solicitud","Hasta la Approbation"]}'::jsonb,
  '[{"bloque":1,"titulo":"Lo que puedes empezar hoy","subtitulo":"No depende de nadie más. Todo esto corre en paralelo, así que se arranca junto."},{"bloque":2,"titulo":"Las traducciones","subtitulo":"En cuanto tengas las copias de los documentos en español."},{"bloque":3,"titulo":"Los formularios y lo que caduca","subtitulo":"Los formularios de NiZzA se firman a mano. Los papeles que caducan valen 3 meses al presentarlos: se piden al final."},{"bloque":4,"titulo":"La entrega","subtitulo":"El sobre completo, en copia simple, a NiZzA en Hannover."},{"bloque":5,"titulo":"Después de entregar","subtitulo":"Aquí manda NiZzA. Lo que sí depende de ti es elegir la vía a tiempo y prepararte mientras esperas."}]'::jsonb,
  '{"lo_que_cambio_con_la_reforma":{"titulo":"Lo que cambió el 01/11/2026 y te favorece","puntos":["Los papeles van en copia simple, bien legible: ya no hacen falta originales ni copias certificadas.","La checklist nueva de NiZzA ya no nombra la apostilla.","Desde el exterior, la competencia de NiZzA también se prueba con el Standortvermerk de la ZSBA.","La Kenntnisprüfung es la regla y NiZzA te anota sola: no hay que inscribirse.","El pensum y el currículum de la carrera solo hacen falta si eliges el Gutachten."]},"leyenda":"El recuadro es el número que ese documento tiene en la checklist de NiZzA (Stand 11/2026). No es el orden en que hay que hacer las cosas: para eso están los bloques. Los puntos en gris, «no va ahora», no desaparecen a propósito: debajo de cada uno dice cuándo te tocaría.","sobre":{"titulo":"Cómo va el sobre, en el orden de la checklist de NiZzA","texto":"Primero el Antrag y después los documentos por su número. Ordenarlo como la checklist ayuda a que encuentren todo y no te pidan cosas dos veces.","orden":["1","2","3","4","5","6","7 (si aplica)","8","9 (si aplica)","10","11","12","13 (si ejerciste)"],"pie":"Todo en copia simple y bien legible, sin fundas plásticas, y cada traducción justo detrás de su documento. Se envía a: NiZzA, Abteilung 1, Berliner Allee 20 A, 30175 Hannover."},"mis_dudas":{"titulo":"Mis dudas para la próxima llamada","ayuda":"Lo que escribas aquí lo revisa Ivan antes de la llamada.","marcador_vacio":"Escribe aquí tus dudas o lo que quieras revisar en la próxima llamada. Se guarda solo."},"errores_frecuentes":{"titulo":"Errores que cuestan meses","puntos":[{"titulo":"Pedir demasiado pronto lo que caduca.","texto":"Antecedentes, certificado médico y Good Standing valen 3 meses al presentarlos. Se piden al final, contando hacia atrás desde el envío."},{"titulo":"Dejar pasar las 4 semanas.","texto":"El Gutachten solo se puede pedir dentro de las 4 semanas desde la fecha de entrada del acuse. Después ya no hay vuelta atrás."},{"titulo":"Mandar originales.","texto":"Lo que entra a NiZzA queda en el expediente. Van copias simples; los originales se guardan por si los piden."},{"titulo":"Tener una solicitud abierta en otro Land.","texto":"No se puede pedir en dos Länder a la vez. Primero se retira la otra."},{"titulo":"Pagar antes de que NiZzA lo pida.","texto":"La FSP y la Kenntnisprüfung se pagan por adelantado, pero solo cuando llega la carta de NiZzA."}]},"autoridad_y_costos":{"titulo":"La autoridad y los costos","filas":[{"etiqueta":"Bundesland","valor":"Niedersachsen"},{"etiqueta":"Ruta","valor":"{genero:médico|médica} · título de fuera de la UE"},{"etiqueta":"Autoridad","valor":"NiZzA, Niedersächsischer Zweckverband zur Approbationserteilung, Abteilung 1"},{"etiqueta":"Dirección de envío","valor":"NiZzA, Abteilung 1, Berliner Allee 20 A, 30175 Hannover"},{"etiqueta":"Contacto","valor":"abteilung1@nizza.niedersachsen.de · a cada solicitante lo atiende la persona que lleva su primera letra del apellido"},{"etiqueta":"Tasa de la FSP","valor":"595 € por adelantado, cuando NiZzA lo pide"},{"etiqueta":"Tasa de la Kenntnisprüfung","valor":"980 € por adelantado, cuando NiZzA lo pide"},{"etiqueta":"Tasa de la Approbation","valor":"100 a 600 €, al final del procedimiento"},{"etiqueta":"Tasa de la Berufserlaubnis","valor":"200 €"}],"otros_costos":"Además de la tasa, NiZzA puede cobrar gastos aparte (copias, el Gutachten si lo eliges, la organización de los exámenes). El costo del Gutachten no está publicado. Traducciones y cursos de alemán van por tu cuenta.","contacto":"NiZzA pide no hacer consultas de estado: escribe cuando revisa. El horario de teléfono cambia: míralo en la página de Abteilung 1 antes de llamar."},"fuentes":{"titulo":"De dónde sale cada dato","oficial":"La lista de documentos y sus números, las caducidades, la forma de los papeles, las traducciones, la elección del Gutachten y sus plazos, las tasas y la forma de los exámenes, que publica NiZzA. Lo de la visa sale de la respuesta escrita de NiZzA del 03/12/2026.","estimacion":"Todos los «plazo» de esta lista son estimaciones de experiencia, salvo las 4 semanas del Gutachten. NiZzA no publica cuánto tarda en responder ni cuánto se espera la FSP; de la Kenntnisprüfung solo dice «varios meses».","documentos":["Checkliste Approbation Drittstaat de NiZzA, Stand 11/2026 (13 puntos)","Informationsblatt Anerkennungsverfahren, Stand 11/2026","Checkliste Berufserlaubnis, Stand 11/2026","FAQ de Abteilung 1, Stand Dezember 2026","Informationsblatt Fachsprachprüfung e Informationsblatt Kenntnisprüfung, Stand 01.01.2026","Antrag de Approbation y Berufserlaubnis y Erklärung zu Parallelverfahren (Stand 11/2026)","Respuesta de NiZzA por e-mail, 03/12/2026","FICHA NIEDERSACHSEN en Drive, actualizada el 04/12/2026"],"fecha_de_version":"Papeles de NiZzA Stand 11/2026 y FAQ Stand Dezember 2026, comprobados contra la página de descargas de NiZzA el 15/12/2026","consejo":"Antes de enviar, baja otra vez los formularios de la página de descargas de NiZzA por si cambiaron."},"pie":"Medical Network LATAM · La lista de documentos es la de la checklist de NiZzA para médicos con título de fuera de la UE (Stand 11/2026). Los plazos estimados son de experiencia, no promesas. NiZzA se reserva el derecho de pedir documentos adicionales."}'::jsonb
)
on conflict (state, route) do update set
  title        = excluded.title,
  rules_label  = excluded.rules_label,
  generated_on = excluded.generated_on,
  cover        = excluded.cover,
  blocks       = excluded.blocks,
  cards        = excluded.cards;

-- 2. The steps (23): added, or updated in place by their code
insert into public.checklist_items (
  code, state, route, source_code,
  block, sort_order, official_number, sobre_order,
  title, body, donde, plazo,
  aviso, caduca, na_default, na_reason
)
values
  ('ni-medico_drittstaat-ni_competencia', 'ni', 'medico_drittstaat', 'ni_competencia', 1, 1, '3', 3, 'Prueba de que NiZzA es competente (Nachweis örtliche Zuständigkeit)', 'Viviendo fuera de Alemania tienes que probar que vas a ejercer en Niedersachsen. Vale UNA de estas tres: una promesa de empleo por escrito (Einstellungszusage) de un empleador de Niedersachsen, un contrato o confirmación escrita de una Hospitation de al menos 3 meses con un empleador de Niedersachsen, o el Standortvermerk de la ZSBA (Zentrale Servicestelle Berufsanerkennung). Si ya vives en Alemania, lo que vale es tu domicilio principal en Niedersachsen (Meldebescheinigung).', 'Un empleador de Niedersachsen o la ZSBA', '1–2 meses', 'No se puede tener una solicitud abierta en otro Bundesland al mismo tiempo: si un día cambias de Land, primero hay que retirar la solicitud de Niedersachsen.', null, false, null),
  ('ni-medico_drittstaat-p1', 'ni', 'medico_drittstaat', 'p1', 1, 2, '2', 2, 'Pasaporte vigente', 'Copia simple y bien legible de tu pasaporte o de tu documento de identidad vigente.', 'Tú', '1 semana', 'Revisa que no venza durante el trámite: el procedimiento dura meses.', null, false, null),
  ('ni-medico_drittstaat-p2', 'ni', 'medico_drittstaat', 'p2', 1, 3, '5', 5, 'Lebenslauf en tabla, sin huecos, con fecha y firma', 'Currículum en tabla y en orden cronológico, SIN HUECOS: todas tus etapas de formación, todos tus trabajos y también los demás periodos, cada uno con el lugar (basta el país), hasta hoy. Al final, fecha y firma. Escríbelo en alemán: lo que no está en alemán va con traducción. Se arma con el formulario de currículum de Medical Network LATAM.', 'Tú, con el formulario de currículum', '1–2 semanas', 'Que no quede ningún mes sin explicar. Y que las fechas coincidan EXACTAMENTE con las de tus certificados.', null, false, null),
  ('ni-medico_drittstaat-ni_titulos', 'ni', 'medico_drittstaat', 'ni_titulos', 1, 4, '6', 6, 'Títulos: todo lo que te permite ejercer sin restricción en {pais}', 'Copia simple de tu formación médica terminada: el título de medicina, las actas o certificados de examen y los demás papeles que en {pais} hacen falta para ejercer sin restricción, por ejemplo la constancia del internado rotativo y el registro o licencia para ejercer. NiZzA remite a la base de datos anabin para ver qué cuenta como formación terminada en cada país.', 'Tu universidad y la autoridad que te habilitó en {pais}', '1–2 meses', 'No mandes originales de tus títulos. NiZzA puede pedir después originales o copias certificadas si lo necesita: guárdalos a mano.', null, false, null),
  ('ni-medico_drittstaat-ni_reconocimiento_ue', 'ni', 'medico_drittstaat', 'ni_reconocimiento_ue', 1, 5, '7', 7, 'Solo si te lo reconocieron en la UE: constancia del reconocimiento', 'Si un país de la Unión Europea, del EEE o Suiza ya reconoció tu título, va la constancia de la autoridad que lo reconoció.', 'La autoridad que reconoció tu título', '1 mes', null, null, true, 'Solo va si un país de la UE, del EEE o Suiza ya reconoció tu título de medicina.'),
  ('ni-medico_drittstaat-i1', 'ni', 'medico_drittstaat', 'i1', 1, 6, '12', 12, 'Certificado de alemán B2', 'Copia simple del certificado de un examen de alemán aprobado en nivel B2 del Marco Común Europeo. Es el punto 12 de la lista: sin este certificado NiZzA no te puede inscribir a la Fachsprachprüfung.', 'Instituto donde rendiste el B2', '1 semana', null, null, false, null),
  ('ni-medico_drittstaat-p0', 'ni', 'medico_drittstaat', 'p0', 1, 7, '—', null, 'Averiguar cuánto tardan los papeles que caducan', 'Son tres: los antecedentes penales de {pais} (Nr. 10), el certificado médico (Nr. 11) y el Good Standing (Nr. 13, si ejerciste). Los tres valen como máximo 3 meses el día en que los presentas a NiZzA. Hoy no los pides: averiguas cuánto tarda cada uno, para pedirlos contando hacia atrás desde el día en que va a salir el sobre.', 'Quien los emite en {pais}', '1–2 semanas', null, null, false, null),
  ('ni-medico_drittstaat-t1', 'ni', 'medico_drittstaat', 't1', 2, 8, '—', null, 'Traducción jurada al alemán', 'Todo lo que no está en alemán, sobre todo los títulos, va con traducción al ALEMÁN de un traductor público o jurado (öffentlich bestellt oder beeidigt). Puede ser en Alemania o en {pais}: si es en el extranjero, tiene que venir de alguien facultado allá para hacer traducciones juradas. Los antecedentes penales y el Good Standing pueden ir traducidos al alemán o al inglés.', 'Traductor público o jurado', '1–2 meses', null, null, false, null),
  ('ni-medico_drittstaat-e1', 'ni', 'medico_drittstaat', 'e1', 3, 9, '1', 1, 'Formulario de solicitud (Antrag) de NiZzA', 'El formulario de NiZzA para la Approbation (sirve también para la Berufserlaubnis), completo y firmado. Nombre y apellidos tal como están en tu partida de nacimiento. En la parte V declaras si ya pediste la Approbation o una Berufserlaubnis en otro Bundesland. Bájalo de la página de descargas de NiZzA (Abteilung 1) el día que lo llenes.', 'Web de NiZzA, descargas de Abteilung 1', '1 semana', null, null, false, null),
  ('ni-medico_drittstaat-ni_parallel', 'ni', 'medico_drittstaat', 'ni_parallel', 3, 10, '4', 4, 'Erklärung zu Parallelverfahren (formulario nuevo)', 'Formulario de NiZzA, firmado: declaras que el día de la solicitud no tienes otro procedimiento de Approbation ni de Berufserlaubnis abierto en otro Bundesland.', 'Web de NiZzA, descargas de Abteilung 1', '1 semana', 'Pedir en dos Länder a la vez no es posible. Si tienes una solicitud abierta en otro Land, primero hay que retirarla.', null, false, null),
  ('ni-medico_drittstaat-ni_straffreiheit', 'ni', 'medico_drittstaat', 'ni_straffreiheit', 3, 11, '8', 8, 'Erklärung über Straffreiheit', 'Formulario de NiZzA, firmado: tu declaración sobre causas penales.', 'Web de NiZzA, descargas de Abteilung 1', '1 semana', null, null, false, null),
  ('ni-medico_drittstaat-p4', 'ni', 'medico_drittstaat', 'p4', 3, 12, '10', 10, 'Antecedentes penales de {pais} (y de cada país donde viviste)', 'Certificado de la policía o de la justicia de que no tienes ningún proceso judicial abierto. Va uno de cada país donde viviste, donde estudiaste (aunque sea una parte de la carrera) o donde estuviste más de 3 meses. Copia simple, traducida al alemán o al inglés.', 'Policía o justicia de {pais}', '1 mes', null, 'Máximo 3 meses de antigüedad el día en que lo presentas a NiZzA, no el día en que lo pides.', false, null),
  ('ni-medico_drittstaat-e3', 'ni', 'medico_drittstaat', 'e3', 3, 13, '11', 11, 'Certificado médico (ärztliche Bescheinigung)', 'En el formulario de NiZzA. Lo firma un médico que ejerza en Alemania o el médico asesor (Beratungsarzt) de la embajada alemana en {pais}.', 'Un médico que ejerza en Alemania o el médico asesor de la embajada alemana', '1–2 semanas', null, 'Máximo 3 meses de antigüedad el día en que lo presentas a NiZzA.', false, null),
  ('ni-medico_drittstaat-p3', 'ni', 'medico_drittstaat', 'p3', 3, 14, '13', 13, 'Certificate of Good Standing', 'Certificado de la autoridad de cada país donde ejerciste como {genero:médico|médica}: dice que no tienes ningún proceso profesional ni disciplinario abierto. Copia simple, traducida al alemán o al inglés.', 'Autoridad sanitaria o colegio médico de {pais}', '1–2 meses', null, 'Máximo 3 meses de antigüedad el día en que lo presentas a NiZzA.', false, 'No va si nunca ejerciste como {genero:médico|médica}.'),
  ('ni-medico_drittstaat-p5', 'ni', 'medico_drittstaat', 'p5', 3, 15, '9', 9, 'Führungszeugnis alemán Belegart O (solo si viviste en Alemania)', 'Solo si alguna vez tuviste o tienes domicilio en Alemania. Se pide en la oficina de empadronamiento, Belegart O, con Verwendungszweck «Approbation BÄO».', 'Oficina de empadronamiento (Einwohnermeldeamt)', '1–3 semanas', null, 'Máximo 3 meses de antigüedad el día en que lo presentas a NiZzA.', true, 'Solo va si viviste o vives en Alemania.'),
  ('ni-medico_drittstaat-b5', 'ni', 'medico_drittstaat', 'b5', 3, 16, '—', null, 'Una persona con dirección en Alemania para recibir la Approbation', 'NiZzA solo entrega la Approbation dentro de Alemania. Si vives fuera, nombra a una persona de confianza con dirección en Alemania. El Antrag trae una sección de poder (Vollmacht) para eso: con nombre, dirección, e-mail y teléfono de esa persona, y tu firma.', 'Tú, en el Antrag', '1 semana', null, null, false, null),
  ('ni-medico_drittstaat-e4', 'ni', 'medico_drittstaat', 'e4', 4, 17, '—', null, 'Mandar el sobre', 'Por correo postal o por mensajería a: NiZzA, Abteilung 1, Berliner Allee 20 A, 30175 Hannover. Si estás en Hannover, también se puede dejar sin contacto en el buzón de la entrada o en el contenedor de correo del piso 6. Todo en copia simple y bien legible, sin fundas plásticas. Antes de cerrar, escanea todo tal como va. Para tener prueba de que llegó, mándalo certificado (per Einschreiben).', 'Correo postal o mensajería', '1–2 semanas', 'NiZzA está cerrado del 24/12/2026 al 03/01/2027: esos días no se reciben papeles en el edificio. Y no hace falta preguntar por el estado: NiZzA pide no hacer consultas y escribe cuando revisa.', null, false, null),
  ('ni-medico_drittstaat-b1', 'ni', 'medico_drittstaat', 'b1', 5, 18, '—', null, 'Acuse de recibo y papeles para la visa', 'Cuando llega tu solicitud, NiZzA te manda un acuse de recibo (qualifizierte Eingangsbestätigung) con la fecha de entrada y el formulario del Gutachten. Para la visa, NiZzA respondió por escrito el 03/12/2026: en medicina no emite ningún Defizitbescheid ni cartas especiales para la visa. Tu trámite se prueba con sus últimas cartas y correos, y si eso le alcanza a la embajada lo decide solo la embajada. Si la embajada te pide un acuse con fecha actual, se pide escribiendo a abteilung1@nizza.niedersachsen.de.', 'NiZzA, por correo o e-mail', 'Sin plazo publicado', 'Antes de calcular el viaje, pregunta en la embajada alemana en {pais} qué papel de NiZzA acepta para tu visa.', null, false, null),
  ('ni-medico_drittstaat-ni_via', 'ni', 'medico_drittstaat', 'ni_via', 5, 19, '—', null, 'Kenntnisprüfung o Gutachten: la decisión', 'Desde el 01/11/2026 la Kenntnisprüfung es la regla: si no eliges nada, NiZzA te anota sola para la Kenntnisprüfung cuando están los demás requisitos, sin que tengas que inscribirte ni escribir. El Gutachten (comparar tu formación con la alemana) solo se hace si lo pides con el formulario «Gleichwertigkeitsprüfung (Gutachten)» que llega con el acuse de recibo, dentro de las 4 SEMANAS contadas desde la fecha de entrada que figura en ese acuse. La decisión es VINCULANTE: después no se puede cambiar de camino. Si el Gutachten encuentra diferencias esenciales, igual hay que dar la Kenntnisprüfung.', 'Tú, con Ivan', '4 semanas', 'Es una decisión de dinero y de meses, y no tiene marcha atrás: la cerramos juntos antes de mandar el sobre, para que cuando llegue el acuse solo haya que firmar.', null, false, null),
  ('ni-medico_drittstaat-ni_gutachten', 'ni', 'medico_drittstaat', 'ni_gutachten', 5, 20, '—', null, 'Solo con Gutachten: los papeles extra', 'Un Lebenslauf en tabla firmado a mano, con tus etapas de formación y tus trabajos; un resumen personalizado de las materias de la carrera con sus horas; un currículum personalizado con los contenidos de cada materia; y pruebas de tu experiencia y de tu formación continua (NiZzA recomienda un certificado de trabajo detallado de tu último empleador, con lo que hacías y lo que aprendiste). Copias simples, traducidas al alemán o al inglés. Tienen que LLEGAR a NiZzA dentro de los 6 meses desde la solicitud.', 'Tu universidad y tus empleadores', '1–2 meses', 'NiZzA no publica cuánto cuesta el Gutachten: se cobra aparte, como gasto.', null, true, 'Solo si eliges el Gutachten. Con la Kenntnisprüfung no hacen falta.'),
  ('ni-medico_drittstaat-b2', 'ni', 'medico_drittstaat', 'b2', 5, 21, '—', null, 'Fachsprachprüfung (FSP)', 'Examen de alemán médico, orientado al C1. No te inscribes tú: cuando NiZzA tiene todos tus papeles, te pide pagar 595 € por adelantado (solo cuando te lo pide). Con el pago, NiZzA te inscribe en la Ärztekammer Niedersachsen, que te invita a una fecha según su lista de espera. Son tres partes de 20 minutos cada una: conversación con un paciente simulado, informe escrito y conversación con un médico. Se puede repetir sin límite de intentos. Si ya aprobaste la FSP en la Ärztekammer de otro Bundesland, va una copia del aprobado con tu solicitud.', 'Ärztekammer Niedersachsen', 'Sin plazo publicado', 'NiZzA no da fechas: las da la Kammer por lista de espera. Si no te presentas y no pueden dar tu lugar a otro, igual pagas. Prepárala desde ya, no cuando llegue la carta.', null, false, null),
  ('ni-medico_drittstaat-b3', 'ni', 'medico_drittstaat', 'b3', 5, 22, '—', null, 'Si la quieres: Berufserlaubnis para trabajar mientras tanto', 'Para pedirla hace falta una promesa de empleo escrita del futuro empleador (con la fecha de inicio y la duración del empleo) o una copia del contrato: aquí no sirven ni el domicilio ni la Hospitation. NiZzA recomienda pedirla junto con la Approbation. Con ella trabajas como un médico asistente, bajo la supervisión de un médico con Approbation. Cuesta 200 €. Se concede como máximo por 2 años en toda Alemania: se suman las de todos los Bundesländer y cuenta el tiempo concedido aunque no lo uses. No se puede pausar.', 'NiZzA', '1–2 meses', 'Es voluntaria: para la Approbation no hace falta. Si decides no pedirla, márcalo como hecho.', null, false, null),
  ('ni-medico_drittstaat-b4', 'ni', 'medico_drittstaat', 'b4', 5, 23, '—', null, 'Kenntnisprüfung', 'NiZzA te anota sola. A su tiempo te manda una carta para pagar 980 € por adelantado (solo cuando te lo pide); con el pago, la Ärztekammer Niedersachsen te invita a una fecha según su lista de espera. Hoy la espera es de varios meses. Es en Hannover, en alemán y en un solo día: primero un paciente simulado (anamnesis y examen físico, máximo 20 minutos, y el informe escrito con anamnesis, diagnóstico, pronóstico, plan de tratamiento y epicrisis, máximo 30) y después la conversación con la comisión de 3 examinadores, en grupo de hasta 4 personas, de 60 a 90 minutos por persona. Materias: Medicina Interna y Cirugía, más urgencias, farmacología clínica, imagen, radioprotección, marco legal del ejercicio y comunicación con el paciente, la familia y otros profesionales. 3 intentos en total.', 'Ärztekammer Niedersachsen, en Hannover', 'Varios meses', 'No se puede elegir la fecha, y la citación puede llegar solo 5 días antes: la preparación tiene que estar lista antes de que llegue la carta. Si faltas sin justificar, pagas igual los costos de esa fecha.', null, false, null)
on conflict (code) do update set
  source_code     = excluded.source_code,
  block           = excluded.block,
  sort_order      = excluded.sort_order,
  official_number = excluded.official_number,
  sobre_order     = excluded.sobre_order,
  title           = excluded.title,
  body            = excluded.body,
  donde           = excluded.donde,
  plazo           = excluded.plazo,
  aviso           = excluded.aviso,
  caduca          = excluded.caduca,
  na_default      = excluded.na_default,
  na_reason       = excluded.na_reason,
  archived        = false;

-- 3. Steps of this Bundesland + route from a template, missing from the JSON
update public.checklist_items
   set archived = true
 where state = 'ni'
   and route = 'medico_drittstaat'
   and source_code is not null
   and not archived
   and code not in (
    'ni-medico_drittstaat-ni_competencia',
    'ni-medico_drittstaat-p1',
    'ni-medico_drittstaat-p2',
    'ni-medico_drittstaat-ni_titulos',
    'ni-medico_drittstaat-ni_reconocimiento_ue',
    'ni-medico_drittstaat-i1',
    'ni-medico_drittstaat-p0',
    'ni-medico_drittstaat-t1',
    'ni-medico_drittstaat-e1',
    'ni-medico_drittstaat-ni_parallel',
    'ni-medico_drittstaat-ni_straffreiheit',
    'ni-medico_drittstaat-p4',
    'ni-medico_drittstaat-e3',
    'ni-medico_drittstaat-p3',
    'ni-medico_drittstaat-p5',
    'ni-medico_drittstaat-b5',
    'ni-medico_drittstaat-e4',
    'ni-medico_drittstaat-b1',
    'ni-medico_drittstaat-ni_via',
    'ni-medico_drittstaat-ni_gutachten',
    'ni-medico_drittstaat-b2',
    'ni-medico_drittstaat-b3',
    'ni-medico_drittstaat-b4'
   );

commit;

-- Check: active steps should be 23.
select count(*) filter (where not archived) as pasos_activos,
       count(*) filter (where archived)     as pasos_archivados
  from public.checklist_items
 where state = 'ni' and route = 'medico_drittstaat' and source_code is not null;
