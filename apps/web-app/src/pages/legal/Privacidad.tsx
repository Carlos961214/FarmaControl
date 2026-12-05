import LegalLayout, { Seccion } from './LegalLayout'
import { legal } from './datosLegales'

const SECCIONES = [
  'Responsable del tratamiento',
  'Marco legal',
  'Qué datos tratamos',
  'Para qué los usamos (finalidades)',
  'Datos sensibles y datos de terceros',
  'Autorización',
  'Con quién los compartimos y proveedores',
  'Transferencia y transmisión internacional',
  'Seguridad',
  'Conservación',
  'Tus derechos',
  'Cómo presentar consultas y reclamos',
  'Almacenamiento en el dispositivo (cookies)',
  'Menores de edad',
  'Cambios a esta política',
].map((titulo) => ({ titulo }))

export default function Privacidad() {
  return (
    <LegalLayout
      titulo="Política de privacidad y tratamiento de datos personales"
      resumen="Explicamos qué datos personales se manejan en FarmaControl, para qué se usan, cómo se protegen y cómo puedes ejercer tus derechos, de acuerdo con la Ley 1581 de 2012 (Habeas Data) y sus normas reglamentarias."
      secciones={SECCIONES}
    >
      <Seccion n={1} titulo={SECCIONES[0].titulo}>
        <p>
          <b>{legal.titular}</b>, {legal.nit}, con domicilio en {legal.direccion}, {legal.ciudad}. Correo para asuntos
          de datos personales: {legal.correo}. Teléfono: {legal.telefono}.
        </p>
      </Seccion>

      <Seccion n={2} titulo={SECCIONES[1].titulo}>
        <p>
          Esta política cumple la Ley 1581 de 2012, el Decreto 1377 de 2013 (incorporado en el Decreto 1074 de 2015) y
          demás normas que los modifiquen o complementen. El artículo 15 de la Constitución Política reconoce el derecho
          de todas las personas a conocer, actualizar y rectificar la información que se haya recogido sobre ellas.
        </p>
      </Seccion>

      <Seccion n={3} titulo={SECCIONES[2].titulo}>
        <ul>
          <li><b>Personal de la droguería (personas usuarias):</b> nombre, nombre de usuario, rol, fecha del último ingreso, contraseña (guardada cifrada, nunca en texto legible) y registro de las operaciones que realizas.</li>
          <li><b>Pacientes y profesionales que aparecen en una fórmula médica</b> (solo cuando la venta lo exige): nombre y documento del paciente; nombre, registro profesional y datos de la fórmula del médico.</li>
          <li><b>Imágenes</b> que tomas con la cámara de productos, cajas, lotes y etiquetas para leerlas.</li>
          <li><b>Datos técnicos de seguridad:</b> identificador de sesión (token), fechas y horas de acceso y datos mínimos necesarios para limitar el uso y detectar abusos.</li>
        </ul>
        <p>No recolectamos datos para publicidad ni hacemos perfiles comerciales.</p>
      </Seccion>

      <Seccion n={4} titulo={SECCIONES[3].titulo}>
        <ul>
          <li>Crear y administrar cuentas, autenticarte y aplicar los permisos de cada rol.</li>
          <li>Operar el inventario y las ventas de la droguería, con trazabilidad de quién hizo cada operación.</li>
          <li>Cumplir obligaciones legales y sanitarias: libro de control especial, registro de fórmulas, temperatura y humedad, y atender requerimientos de autoridades competentes.</li>
          <li>Leer productos, lotes y fechas con ayuda de la cámara y de inteligencia artificial.</li>
          <li>Mantener la seguridad del sistema, hacer copias de respaldo y prevenir fraudes o usos indebidos.</li>
          <li>Atender consultas, reclamos y solicitudes de las personas titulares.</li>
        </ul>
      </Seccion>

      <Seccion n={5} titulo={SECCIONES[4].titulo}>
        <p>
          Los datos de una fórmula médica pueden revelar información de <b>salud</b>, que la ley considera dato
          sensible. Por eso: (a) no estás obligado a autorizar su tratamiento, salvo cuando una norma lo exija para
          dispensar el medicamento (por ejemplo, los de control especial); (b) solo se usan para dispensar, llevar el
          libro oficial y cumplir obligaciones legales; (c) solo los ven los roles autorizados; y (d) no se usan para otros fines.
        </p>
        <p>
          Quien registra datos de un paciente o de un médico debe contar con su conocimiento y, cuando sea necesario,
          con su autorización, y registrar solo los datos que la operación requiere.
        </p>
      </Seccion>

      <Seccion n={6} titulo={SECCIONES[5].titulo}>
        <p>
          Al usar FarmaControl o suministrar tus datos, autorizas de manera previa, expresa e informada su tratamiento
          conforme a esta política. Puedes revocar la autorización o solicitar la supresión de tus datos cuando no
          exista un deber legal o contractual de conservarlos (por ejemplo, los registros sanitarios y contables).
        </p>
      </Seccion>

      <Seccion n={7} titulo={SECCIONES[6].titulo}>
        <p>No vendemos datos personales. Para prestar el servicio usamos proveedores que actúan como encargados del tratamiento y siguen nuestras instrucciones:</p>
        <ul>
          <li><b>Vercel</b>: alojamiento de la aplicación y del servidor.</li>
          <li><b>Hasura Cloud</b>: capa de acceso a la base de datos.</li>
          <li><b>Neon</b>: base de datos PostgreSQL.</li>
          <li><b>Google (API Gemini)</b>: análisis de imágenes cuando usas la lectura con inteligencia artificial.</li>
          <li><b>GitHub</b>: ejecución de las copias de respaldo cifradas.</li>
        </ul>
        <p>También podemos entregar información a autoridades competentes cuando la ley lo exija.</p>
      </Seccion>

      <Seccion n={8} titulo={SECCIONES[7].titulo}>
        <p>
          Algunos de estos proveedores almacenan o procesan datos fuera de Colombia. Esa transmisión o transferencia se
          hace con tu autorización y bajo las condiciones de la Ley 1581 de 2012 (artículo 26 y normas
          reglamentarias), exigiendo medidas de seguridad adecuadas.
        </p>
      </Seccion>

      <Seccion n={9} titulo={SECCIONES[8].titulo}>
        <ul>
          <li>Comunicaciones cifradas (HTTPS) entre tu dispositivo y el servidor.</li>
          <li>Contraseñas almacenadas con un algoritmo de cifrado de una sola vía.</li>
          <li>Permisos por rol, revocación de sesiones y límite de intentos y de uso.</li>
          <li>Copias de respaldo cifradas y verificadas, y secretos guardados fuera del código.</li>
        </ul>
        <p>
          Ningún sistema es infalible. Si detectas un uso indebido o un posible acceso no autorizado, avísanos de
          inmediato al correo indicado.
        </p>
      </Seccion>

      <Seccion n={10} titulo={SECCIONES[9].titulo}>
        <p>
          Conservamos los datos mientras tengas relación con el establecimiento y durante el tiempo que exijan las
          normas sanitarias, contables y tributarias para los registros de inventario, ventas, fórmulas y control
          especial. Cumplido ese plazo, se suprimen o se anonimizan. Las imágenes tomadas para la lectura con cámara se
          usan para ese análisis y no se conservan como registro de personas.
        </p>
      </Seccion>

      <Seccion n={11} titulo={SECCIONES[10].titulo}>
        <p>Como titular de datos personales tienes derecho a:</p>
        <ul>
          <li>conocer, actualizar y rectificar tus datos;</li>
          <li>solicitar prueba de la autorización otorgada;</li>
          <li>ser informado del uso que se ha dado a tus datos;</li>
          <li>presentar quejas ante la Superintendencia de Industria y Comercio (SIC) por infracciones a la ley;</li>
          <li>revocar la autorización y solicitar la supresión de los datos cuando no se respeten los principios, derechos y garantías legales, o no exista un deber de conservarlos;</li>
          <li>acceder de forma gratuita a tus datos personales.</li>
        </ul>
      </Seccion>

      <Seccion n={12} titulo={SECCIONES[11].titulo}>
        <p>
          Escribe a {legal.correo} o a {legal.direccion}, {legal.ciudad}, indicando tu nombre, documento, la solicitud
          y un medio para responderte.
        </p>
        <ul>
          <li><b>Consultas:</b> las respondemos en un máximo de diez (10) días hábiles; si no es posible, te avisamos el motivo y la nueva fecha, que no superará cinco (5) días hábiles adicionales.</li>
          <li><b>Reclamos</b> (corrección, actualización, supresión o por presunto incumplimiento): los atendemos en un máximo de quince (15) días hábiles; si no es posible, te informamos el motivo y la nueva fecha, que no superará ocho (8) días hábiles adicionales.</li>
        </ul>
        <p>
          Si no estás conforme con la respuesta, puedes acudir a la Superintendencia de Industria y Comercio, una vez
          agotado este trámite.
        </p>
      </Seccion>

      <Seccion n={13} titulo={SECCIONES[12].titulo}>
        <p>
          FarmaControl no usa cookies de publicidad ni de seguimiento. Para funcionar guarda en tu navegador, en el
          almacenamiento local, lo estrictamente necesario: el token de tu sesión (en la pestaña, o hasta 7 días si
          eliges «Mantener sesión iniciada»), una copia reciente de los datos para consultarlos más rápido y
          preferencias de la interfaz, como los bloques abiertos del menú. Al cerrar sesión se borra el token y la copia de datos.
        </p>
      </Seccion>

      <Seccion n={14} titulo={SECCIONES[13].titulo}>
        <p>
          El servicio está dirigido a personal de la droguería mayor de edad. No está diseñado para que lo usen
          menores. Los datos de pacientes menores de edad que aparezcan en una fórmula se tratan con especial cuidado y
          solo para dispensar el medicamento y cumplir obligaciones legales, respetando el interés superior del menor.
        </p>
      </Seccion>

      <Seccion n={15} titulo={SECCIONES[14].titulo}>
        <p>
          Podemos actualizar esta política. Publicaremos la versión vigente en esta página con su fecha. Si el cambio
          es sustancial, lo informaremos dentro de la aplicación.
        </p>
      </Seccion>
    </LegalLayout>
  )
}
