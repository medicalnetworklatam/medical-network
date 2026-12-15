-- =============================================================================
-- Checklist template: be-medico_drittstaat.json
-- =============================================================================
-- Made by "npm run checklist-sql" from content/checklists/be-medico_drittstaat.json.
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
  'be',
  'medico_drittstaat',
  'Expediente Berlin · Médico · título de fuera de la UE (Drittstaat)',
  'Reforma del 01/11/2026 (solicitudes desde el 01/11/2026)',
  '2026-12-15'::date,
  '{"eyebrow":"Medical Network LATAM","titulo":"Expediente de {nombre}","subtitulo":"{perfil} · Los papeles que pide el LAGeSo (Landesamt für Gesundheit und Soziales) de Berlin, con las reglas nuevas del 01/11/2026.","barra_de_avance":{"titulo":"Mi avance hacia la Approbation","hitos":["Papeles","Traducciones","Formularios","Entrega","Exámenes"]},"metricas":["Ahora mismo","Avance del expediente","Hasta entregar la solicitud","Hasta la Approbation"]}'::jsonb,
  '[{"bloque":1,"titulo":"Lo que puedes empezar hoy","subtitulo":"No depende de nadie más. Todo esto corre en paralelo, así que se arranca junto."},{"bloque":2,"titulo":"Las traducciones","subtitulo":"En cuanto tengas las copias de los documentos en español."},{"bloque":3,"titulo":"Los formularios, la vía y lo que caduca","subtitulo":"El Antrag se firma a mano y la vía se decide antes de mandar el sobre. Lo que caduca y lo que todavía no tengas se puede mandar después."},{"bloque":4,"titulo":"La entrega","subtitulo":"El sobre en copia simple, por correo al LAGeSo."},{"bloque":5,"titulo":"Después de entregar","subtitulo":"Aquí manda el LAGeSo. Lo que sí depende de ti es inscribirte a la FSP a tiempo y prepararte mientras esperas."}]'::jsonb,
  '{"lo_que_cambio_con_la_reforma":{"titulo":"Lo que cambió el 01/11/2026 y te favorece","puntos":["Solo copias simples: ya no hacen falta copias certificadas, apostilla ni legalización.","Se aceptan traducciones de un traductor jurado de {pais}.","Desde el exterior, la competencia de Berlín se prueba con la ZSBA o con postulaciones: no hace falta contrato.","La Kenntnisprüfung es la regla: el Gutachten previo ya no es el camino obligado."]},"leyenda":"El recuadro es el número que ese documento tiene en la checklist del LAGeSo (Stand noviembre 2026). No es el orden en que hay que hacer las cosas: para eso están los bloques. Los puntos en gris, «no va ahora», no desaparecen a propósito: debajo de cada uno dice cuándo te tocaría.","sobre":{"titulo":"Cómo va el sobre, en el orden de la checklist del LAGeSo","texto":"Los documentos por su número. Ordenarlo como la checklist ayuda a que encuentren todo y no te pidan cosas dos veces. Lo que todavía no tengas lo mandas después, en lo posible todo junto.","orden":["1","2","3","4","5","7 (puede ir después)","8 (puede ir después)","9 (puede ir después)","10","11 (solo con Gutachten)","12 (puede ir después)"],"pie":"Todo en copia simple, cada traducción justo detrás de su documento. El Nr. 6 no va en el sobre: llega directo del Bundesamt für Justiz. Se envía a: Landesamt für Gesundheit und Soziales, IV A 2, Postfach 31 09 29, 10639 Berlin."},"mis_dudas":{"titulo":"Mis dudas para la próxima llamada","ayuda":"Lo que escribas aquí lo revisa Ivan antes de la llamada.","marcador_vacio":"Escribe aquí tus dudas o lo que quieras revisar en la próxima llamada. Se guarda solo."},"errores_frecuentes":{"titulo":"Errores que cuestan meses","puntos":[{"titulo":"Usar un Antrag viejo.","texto":"La checklist pide el formulario del 01/11/2026. Bájalo de la web el día que lo llenes."},{"titulo":"Dejar pasar las 4 semanas.","texto":"La decisión por el Gutachten tiene que LLEGAR al LAGeSo dentro de las 4 semanas desde que llega tu solicitud. Después ya no hay vuelta atrás."},{"titulo":"Mandar el Lebenslauf sin firma a mano.","texto":"En Berlín la checklist pide firma de puño y letra y fecha."},{"titulo":"Pedir demasiado pronto lo que caduca.","texto":"Führungszeugnis, antecedentes, Good Standing y certificado médico valen 3 meses hasta que LLEGAN. Se pueden mandar después: aprovéchalo."},{"titulo":"Esperar la carta para empezar con la FSP.","texto":"Te inscribes tú con el acuse de recibo. Si ya la preparaste, ganas meses."}]},"autoridad_y_costos":{"titulo":"La autoridad y los costos","filas":[{"etiqueta":"Bundesland","valor":"Berlin"},{"etiqueta":"Ruta","valor":"{genero:médico|médica} · título de fuera de la UE"},{"etiqueta":"Autoridad","valor":"Landesamt für Gesundheit und Soziales (LAGeSo), Referat IV A"},{"etiqueta":"Dirección de envío","valor":"Landesamt für Gesundheit und Soziales, IV A 2, Postfach 31 09 29, 10639 Berlin"},{"etiqueta":"Contacto","valor":"bqfg@lageso.berlin.de · teléfono martes y jueves de 1 a 3 de la tarde"},{"etiqueta":"Tasa de la FSP","valor":"550 € (la cobra la Ärztekammer Berlin)"},{"etiqueta":"Tasa de la Kenntnisprüfung","valor":"540 €"},{"etiqueta":"Tasa de la Approbation","valor":"250 € si al presentar te decides por la Kenntnisprüfung · 430 € con Gutachten"},{"etiqueta":"Tasa de la Berufserlaubnis","valor":"150 € con la formación terminada"}],"otros_costos":"Gutachten, solo si lo eliges: en promedio 1.773 a 2.400 € según el trabajo, aparte de la tasa. Führungszeugnis alemán, traducciones y cursos de alemán van por tu cuenta.","contacto":"No hace falta ir en persona: las citas son solo por acuerdo previo y explicando el motivo, escribiendo a bqfg@lageso.berlin.de. En cada correo va tu nombre y apellido, para que llegue a quien lleva tu expediente."},"fuentes":{"titulo":"De dónde sale cada dato","oficial":"La lista de documentos y sus números, las caducidades, la forma de los papeles, la elección del Gutachten, las tasas y la forma de los exámenes, que publica el LAGeSo. Lo de las traducciones de {pais}, la apostilla, la tasa de 250 € y los plazos del acuse y de la admisión sale de las respuestas escritas del LAGeSo del 30/11 y del 03/12/2026.","estimacion":"Todos los «plazo» de esta lista son estimaciones de experiencia, salvo los 3 a 4 meses del acuse, que dio el LAGeSo. El LAGeSo no publica cuánto se espera la FSP ni la Kenntnisprüfung.","documentos":["Checkliste Approbation/Berufserlaubnis bei Ausbildung in einem Drittstaat del LAGeSo, Stand noviembre 2026 (12 puntos)","Antrag del LAGeSo, Stand 01/11/2026","Hinweise zum Fachsprachentest für Ärztinnen/Ärzte, Stand marzo 2026","Verfahrensgrundsätze zur Durchführung von Kenntnisprüfungen (Ärzte)","Gebührenübersicht del LAGeSo (Stand diciembre 2022, republicada el 20/11/2026)","Respuestas del LAGeSo por e-mail, 30/11/2026 y 03/12/2026","FICHA BERLIN en Drive, verificada el 27/11/2026 y completada el 04/12/2026"],"fecha_de_version":"Checklist Stand noviembre 2026 y Antrag del 01/11/2026, comprobados contra la página del LAGeSo el 15/12/2026","consejo":"Antes de enviar, baja el Antrag otra vez de la web del LAGeSo por si cambió."},"pie":"Medical Network LATAM · La lista de documentos es la de la checklist del LAGeSo para médicos con título de fuera de la UE (Stand noviembre 2026). Los plazos estimados son de experiencia, no promesas. La autoridad se reserva el derecho de pedir documentos adicionales."}'::jsonb
)
on conflict (state, route) do update set
  title        = excluded.title,
  rules_label  = excluded.rules_label,
  generated_on = excluded.generated_on,
  cover        = excluded.cover,
  blocks       = excluded.blocks,
  cards        = excluded.cards;

-- 2. The steps (20): added, or updated in place by their code
insert into public.checklist_items (
  code, state, route, source_code,
  block, sort_order, official_number, sobre_order,
  title, body, donde, plazo,
  aviso, caduca, na_default, na_reason
)
values
  ('be-medico_drittstaat-be_competencia', 'be', 'medico_drittstaat', 'be_competencia', 1, 1, '1', 1, 'Prueba de que Berlín es competente (Nachweise über die Zuständigkeit)', 'Desde el exterior vale UNA de estas tres: el Standortvermerk de la ZSBA (Zentrale Servicestelle Berufsanerkennung), al menos 3 postulaciones a puestos vacantes en Berlín, o invitaciones a entrevistas de trabajo. Si ya vives en Berlín: una promesa de empleo para un puesto en Berlín o un registro actual de tu domicilio principal (Melderegisterauszug).', 'La ZSBA o empleadores de Berlín', '1–2 meses', 'La asesoría de la ZSBA es gratis y el LAGeSo la recomienda a quien vive fuera (recognition@arbeitsagentur.de). Si vas por las postulaciones, guarda desde el primer día cada correo enviado y cada respuesta.', null, false, null),
  ('be-medico_drittstaat-p2', 'be', 'medico_drittstaat', 'p2', 1, 2, '3', 3, 'Lebenslauf en tabla, firmado a mano', 'Currículum en tabla y en orden cronológico, con tus etapas de formación, tu carrera profesional y todos tus trabajos, cada uno con el lugar, hasta hoy. Al final, fecha y firma A MANO. Escríbelo en alemán: lo que no está en alemán va con traducción. Se arma con el formulario de currículum de Medical Network LATAM.', 'Tú, con el formulario de currículum', '1–2 semanas', 'Que las fechas coincidan EXACTAMENTE con las de tus certificados, y que no quede ningún periodo sin explicar.', null, false, null),
  ('be-medico_drittstaat-p1', 'be', 'medico_drittstaat', 'p1', 1, 3, '4', 4, 'Pasaporte vigente', 'Copia simple de tu pasaporte o de tu documento de identidad.', 'Tú', '1 semana', 'Revisa que no venza durante el trámite: el procedimiento dura meses.', null, false, null),
  ('be-medico_drittstaat-be_nacimiento', 'be', 'medico_drittstaat', 'be_nacimiento', 1, 4, '5', 5, 'Partida de nacimiento (y acta de cambio de nombre, si la hay)', 'Copia simple de tu partida de nacimiento, con su traducción. Si cambiaste de nombre, por ejemplo al casarte, va también el acta de ese cambio.', 'Registro Civil de {pais}', '1 mes', null, null, false, null),
  ('be-medico_drittstaat-be_titulos', 'be', 'medico_drittstaat', 'be_titulos', 1, 5, '10', 9, 'Tu formación terminada: título, internado, licencia y materias con horas', 'Copia simple, con su traducción, de: el título de medicina y los certificados de examen; la constancia de la práctica (en {pais}, el internado rotativo) si era obligatoria para terminar la carrera; el registro o licencia para ejercer en {pais}; y un listado personalizado de materias y horas POR SEMESTRE, con horas teóricas, horas prácticas y contenidos de examen.', 'Tu universidad y la autoridad que te habilitó en {pais}', '1–2 meses', 'El listado de materias tiene que ser POR SEMESTRE y separar horas teóricas y prácticas. Revísalo materia por materia antes de mandarlo a traducir: si falta algo, se corrige en la universidad, no en la traducción.', null, false, null),
  ('be-medico_drittstaat-i1', 'be', 'medico_drittstaat', 'i1', 1, 6, '12', 11, 'Alemán: certificado B2 (y después la FSP)', 'Certificado B2 de alemán general del Goethe-Institut, telc o TestDaF, de no más de 3 años. Después se suma la Fachsprachprüfung C1, que también vale 3 años. No hace falta tenerlos para presentar: se pueden mandar después.', 'Goethe-Institut, telc o TestDaF', '1 semana', null, 'Máximo 3 años de antigüedad cuando llega al LAGeSo.', false, null),
  ('be-medico_drittstaat-p0', 'be', 'medico_drittstaat', 'p0', 1, 7, '—', null, 'Averiguar cuánto tardan los papeles que caducan', 'Son cuatro: el Führungszeugnis alemán (Nr. 6), los antecedentes penales de {pais} (Nr. 7), el Good Standing (Nr. 8, si ejerciste) y el certificado médico (Nr. 9). Los cuatro valen 3 meses contados hasta que LLEGAN al LAGeSo, y se pueden mandar después del sobre. Hoy no los pides: averiguas cuánto tarda cada uno.', 'Quien los emite', '1–2 semanas', null, null, false, null),
  ('be-medico_drittstaat-t1', 'be', 'medico_drittstaat', 't1', 2, 8, '—', null, 'Traducción jurada al alemán', 'Todo documento que no esté en alemán va con traducción de un traductor público o jurado (öffentlich bestellt oder beeidigt). Tú tienes que asegurarte de que el traductor lo es, y poder demostrarlo. Para solicitudes desde el 01/11/2026 el LAGeSo acepta también traductores jurados de {pais}. Lo que está en inglés también se traduce.', 'Traductor público o jurado', '1–2 meses', null, null, false, null),
  ('be-medico_drittstaat-e1', 'be', 'medico_drittstaat', 'e1', 3, 9, '2', 2, 'Formulario de solicitud (Antrag del 01/11/2026)', 'El formulario NUEVO del LAGeSo, versión del 01/11/2026: la checklist pide no usar uno viejo. Marcas Approbation como {genero:médico|médica}; si la quieres, la casilla de la Berufserlaubnis; declaras si ya tuviste una Berufserlaubnis, si pediste la Approbation o si diste una Kenntnisprüfung en otro Bundesland, y si tienes alguna causa penal abierta. Eliges cómo pagas la tasa (transferencia o débito). Firma A MANO. Con tu firma declaras que entendiste la información sobre el Gutachten. Bájalo de la web del LAGeSo el día que lo llenes.', 'Web del LAGeSo', '1 semana', 'Si mandas la solicitud desde el exterior, el LAGeSo empieza a trabajarla recién cuando le llega el pago de la tasa.', null, false, null),
  ('be-medico_drittstaat-be_via', 'be', 'medico_drittstaat', 'be_via', 3, 10, '—', null, 'Kenntnisprüfung o Gutachten: la decisión', 'Desde el 01/11/2026 la Kenntnisprüfung es la regla. Puedes pedir en cambio el Gutachten (comparar tus documentos con la carrera alemana), pero esa decisión tiene que LLEGAR al LAGeSo dentro de las 4 SEMANAS desde que llega tu solicitud, y es VINCULANTE: después no se puede cambiar. El Gutachten cuesta en promedio 1.773 a 2.400 €, según el trabajo, y lleva papeles extra (Nr. 11). Si sale que tu formación no es equivalente, igual tienes que dar y pagar la Kenntnisprüfung. Si al presentar te decides por la Kenntnisprüfung, la tasa de la Approbation es 250 € (con Gutachten, 430 €).', 'Tú, con Ivan', '1 semana', 'Es una decisión de dinero y de meses, y no tiene marcha atrás: la cerramos juntos antes de mandar el sobre.', null, false, null),
  ('be-medico_drittstaat-be_gutachten', 'be', 'medico_drittstaat', 'be_gutachten', 3, 11, '11', 10, 'Solo con Gutachten: currículum de la carrera y pruebas de experiencia', 'El currículum o plan de estudios de tu carrera con los contenidos detallados, con prueba de que era el vigente cuando estudiaste, y las pruebas de tu experiencia y de tus cursos (por ejemplo, certificados detallados de tus empleadores), si los tienes. En el idioma original y con traducción de un traductor jurado.', 'Tu universidad y tus empleadores', '1–2 meses', null, null, true, 'Solo si eliges el Gutachten. Con la Kenntnisprüfung no hacen falta.'),
  ('be-medico_drittstaat-p5', 'be', 'medico_drittstaat', 'p5', 3, 12, '6', null, 'Führungszeugnis alemán (se pide siempre)', 'El certificado de antecedentes alemán «zur Vorlage bei einer Behörde» (el LAGeSo lo escribe Belegart 0; es la Belegart O del Bundesamt für Justiz), con Verwendungszweck «Approbation-BQFG». Se pide aunque nunca hayas vivido en Alemania. En Berlín, en el Bürgeramt; desde el exterior, al Bundesamt für Justiz (la checklist del LAGeSo trae el enlace). Llega directo al LAGeSo: no va en tu sobre.', 'Bürgeramt de Berlín o Bundesamt für Justiz', '1–2 meses', 'Desde el exterior se pide por escrito y tarda semanas: averigua los pasos en la web del Bundesamt für Justiz apenas tengas lista la fecha del sobre.', 'Máximo 3 meses de antigüedad el día en que LLEGA al LAGeSo.', false, null),
  ('be-medico_drittstaat-p4', 'be', 'medico_drittstaat', 'p4', 3, 13, '7', 6, 'Antecedentes penales de {pais} (y de los países donde estudiaste o viviste)', 'Certificado de antecedentes de la policía o de la justicia de tu país de origen, del país donde estudiaste y de los demás países donde viviste. Copia simple con traducción.', 'Policía o justicia de {pais}', '1 mes', null, 'Máximo 3 meses de antigüedad el día en que LLEGA al LAGeSo. Se puede mandar después del sobre.', false, null),
  ('be-medico_drittstaat-p3', 'be', 'medico_drittstaat', 'p3', 3, 14, '8', 7, 'Certificate of Good Standing', 'Certificado de la autoridad de cada país donde ejerciste como {genero:médico|médica}: dice que no tienes procesos profesionales ni disciplinarios. Copia simple con traducción.', 'Autoridad sanitaria o colegio médico de {pais}', '1–2 meses', null, 'Máximo 3 meses de antigüedad el día en que LLEGA al LAGeSo. Se puede mandar después del sobre.', false, 'Se pide de los países donde ejerciste como {genero:médico|médica}.'),
  ('be-medico_drittstaat-e3', 'be', 'medico_drittstaat', 'e3', 3, 15, '9', 8, 'Certificado médico (ärztliche Bescheinigung)', 'En el formulario del LAGeSo. Lo firma un médico con licencia para ejercer en Alemania.', 'Un médico autorizado en Alemania', '1–2 semanas', 'Como se puede mandar después del sobre, lo práctico es sacarlo cuando llegues a Alemania.', 'Máximo 3 meses de antigüedad el día en que LLEGA al LAGeSo.', false, null),
  ('be-medico_drittstaat-e4', 'be', 'medico_drittstaat', 'e4', 4, 16, '—', null, 'Mandar el sobre', 'En COPIA, por correo, a la dirección del Antrag: Landesamt für Gesundheit und Soziales, IV A 2, Postfach 31 09 29, 10639 Berlin. También se puede dejar en el buzón del edificio de Turmstraße 21, Haus A. No hace falta ir en persona. Lo que todavía no tengas (los papeles que caducan, el B2, la FSP) se manda después, en lo posible todo junto. Antes de cerrar, escanea todo tal como va.', 'Correo postal', '1–2 semanas', 'El plazo legal para decidir empieza a correr recién cuando están todos los papeles. Cuanto más completo llegue el sobre, antes arranca.', null, false, null),
  ('be-medico_drittstaat-b1', 'be', 'medico_drittstaat', 'b1', 5, 17, '—', null, 'Acuse de recibo y escrito para la visa', 'El LAGeSo respondió por escrito (03/12/2026): el acuse de recibo (Eingangsbestätigung) llega de 3 a 4 meses después de que entra tu solicitud, con la lista de TODO lo que falta. Con el expediente completo, en otros 6 a 8 meses llega la admisión a la Kenntnisprüfung o, si todavía estás en el exterior, el Feststellungsbescheid (antes llamado Defizitbescheid) para pedir la visa. Ese escrito no se pide aparte: el LAGeSo lo manda por e-mail.', 'El LAGeSo, por correo o e-mail', '3–4 meses', 'El acuse de recibo solo no basta para la visa: la embajada pide el escrito del LAGeSo.', null, false, null),
  ('be-medico_drittstaat-b2', 'be', 'medico_drittstaat', 'b2', 5, 18, '—', null, 'Fachsprachprüfung (FSP)', 'Examen de alemán médico, nivel C1. En Berlín te inscribes TÚ: cuando llega el acuse de recibo del LAGeSo, con él te inscribes en la Ärztekammer Berlin. Cuesta 550 €, se pagan a la Ärztekammer. Son tres partes de 20 minutos: conversación con un paciente simulado, informe escrito y conversación con un médico (que incluye traducir términos, completar abreviaturas y leer valores de laboratorio). Se puede repetir sin límite, siempre el examen entero. Aprobada, la Ärztekammer te manda el certificado por e-mail y tú lo reenvías a bqfg@lageso.berlin.de.', 'Ärztekammer Berlin', 'Sin plazo publicado', 'Prepárala desde ya: puedes inscribirte apenas llegue el acuse de recibo.', null, false, null),
  ('be-medico_drittstaat-b3', 'be', 'medico_drittstaat', 'b3', 5, 19, '—', null, 'Si la quieres: Berufserlaubnis para trabajar mientras tanto', 'Se pide en el mismo Antrag, marcando su casilla. Hace falta la FSP C1 aprobada. Vale solo para trabajar en Berlín y como máximo 2 años en toda Alemania: se suman las de todos los Bundesländer y cuenta el tiempo concedido aunque no lo uses. El LAGeSo puede pedir una Kenntnisprüfung antes de darla o de prorrogarla. Cuesta 150 € con la formación terminada.', 'La misma autoridad', '1–2 meses', 'Es voluntaria: para la Approbation no hace falta. Si decides no pedirla, márcalo como hecho.', null, false, null),
  ('be-medico_drittstaat-b4', 'be', 'medico_drittstaat', 'b4', 5, 20, '—', null, 'Kenntnisprüfung', 'La toma una comisión que nombra el LAGeSo, no la Ärztekammer. Normalmente es de abril a junio y de octubre a diciembre. Es oral y práctica, en alemán, en un día, sola o en grupo de hasta 4 personas, de 60 a 90 minutos por persona. Antes te asignan un paciente: haces la anamnesis y el examen bajo supervisión y escribes un informe con anamnesis, diagnóstico, pronóstico, plan de tratamiento y epicrisis. Materias: Medicina Interna y Cirugía, más urgencias, farmacología clínica, imagen, radioprotección y marco legal del ejercicio; el LAGeSo puede sumar una materia donde encontró una diferencia esencial. Cuesta 540 €.', 'Comisión del LAGeSo', 'Sin plazo publicado', 'La citación llega como mínimo 5 días antes: la preparación tiene que estar lista antes de que abra la ventana de exámenes.', null, false, null)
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
 where state = 'be'
   and route = 'medico_drittstaat'
   and source_code is not null
   and not archived
   and code not in (
    'be-medico_drittstaat-be_competencia',
    'be-medico_drittstaat-p2',
    'be-medico_drittstaat-p1',
    'be-medico_drittstaat-be_nacimiento',
    'be-medico_drittstaat-be_titulos',
    'be-medico_drittstaat-i1',
    'be-medico_drittstaat-p0',
    'be-medico_drittstaat-t1',
    'be-medico_drittstaat-e1',
    'be-medico_drittstaat-be_via',
    'be-medico_drittstaat-be_gutachten',
    'be-medico_drittstaat-p5',
    'be-medico_drittstaat-p4',
    'be-medico_drittstaat-p3',
    'be-medico_drittstaat-e3',
    'be-medico_drittstaat-e4',
    'be-medico_drittstaat-b1',
    'be-medico_drittstaat-b2',
    'be-medico_drittstaat-b3',
    'be-medico_drittstaat-b4'
   );

commit;

-- Check: active steps should be 20.
select count(*) filter (where not archived) as pasos_activos,
       count(*) filter (where archived)     as pasos_archivados
  from public.checklist_items
 where state = 'be' and route = 'medico_drittstaat' and source_code is not null;
