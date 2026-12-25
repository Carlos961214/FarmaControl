import { Link } from 'react-router-dom'
import LegalLayout, { Seccion } from './LegalLayout'
import { legal } from './datosLegales'

const SECCIONES = [
  'Quiénes somos y aceptación',
  'Qué es FarmaControl y qué no es',
  'Cuentas, roles y credenciales',
  'Uso aceptable',
  'Exactitud de la información y responsabilidad profesional',
  'Lectura con cámara y asistencia con inteligencia artificial',
  'Registros, trazabilidad y conservación',
  'Disponibilidad, respaldos y cambios del servicio',
  'Propiedad intelectual',
  'Limitación de responsabilidad',
  'Protección de datos personales',
  'Suspensión y terminación',
  'Ley aplicable y solución de controversias',
  'Contacto',
].map((titulo) => ({ titulo }))

export default function Terminos() {
  return (
    <LegalLayout
      titulo="Términos y condiciones de uso"
      resumen="Estas reglas describen cómo se usa FarmaControl, qué puedes esperar del servicio y cuáles son tus responsabilidades como persona usuaria. Léelas antes de ingresar."
      secciones={SECCIONES}
    >
      <Seccion n={1} titulo={SECCIONES[0].titulo}>
        <p>
          FarmaControl es un sistema web para la gestión de inventario, ventas y registros de una droguería. El servicio
          lo presta <b>{legal.titular}</b> ({legal.nit}), con domicilio en {legal.direccion}, {legal.ciudad} (en adelante,
          «el Titular»).
        </p>
        <p>
          Al iniciar sesión o usar la aplicación declaras que leíste estos términos, que los entiendes y que los aceptas.
          Si no estás de acuerdo, no uses el servicio. El acceso es únicamente para personas autorizadas por el Titular
          (personal de la droguería).
        </p>
      </Seccion>

      <Seccion n={2} titulo={SECCIONES[1].titulo}>
        <p>FarmaControl es una herramienta de apoyo para:</p>
        <ul>
          <li>controlar existencias por producto y por lote, con fechas de vencimiento y despacho por FEFO (primero en vencer, primero en salir);</li>
          <li>registrar ventas, devoluciones, ajustes, cuarentena y faltantes;</li>
          <li>llevar el registro de temperatura y humedad y el libro de medicamentos de control especial;</li>
          <li>registrar la fórmula médica cuando la venta lo exige.</li>
        </ul>
        <p>
          <b>FarmaControl no es un dispositivo médico</b>, no diagnostica, no prescribe y no reemplaza el criterio del
          Director Técnico, del regente de farmacia ni de ningún profesional de la salud. Tampoco sustituye la
          inspección ni el cumplimiento de las obligaciones sanitarias del establecimiento.
        </p>
      </Seccion>

      <Seccion n={3} titulo={SECCIONES[2].titulo}>
        <ul>
          <li>Cada persona tiene un usuario y una contraseña <b>personales e intransferibles</b>. Eres responsable de las acciones hechas con tu cuenta.</li>
          <li>Hay tres roles (auxiliar, regente y administrador) y cada uno ve y puede hacer solo lo que su rol permite.</li>
          <li>No compartas tu contraseña. Si sospechas que otra persona la conoce, avisa al administrador para que la restablezca.</li>
          <li>La opción «Mantener sesión iniciada» deja la sesión abierta hasta 7 días en ese equipo. Úsala únicamente en equipos de la droguería y cierra sesión al terminar el turno si el equipo es compartido.</li>
          <li>El administrador puede desactivar usuarios o cambiar roles; esto cierra las sesiones afectadas en menos de un minuto.</li>
        </ul>
      </Seccion>

      <Seccion n={4} titulo={SECCIONES[3].titulo}>
        <p>Te comprometes a no:</p>
        <ul>
          <li>ingresar datos falsos, alterar registros para ocultar faltantes, vencimientos o ventas, ni dispensar productos de control especial sin los datos que exige la ley;</li>
          <li>acceder a cuentas, datos o funciones que no te corresponden, ni intentar saltarte los controles de seguridad;</li>
          <li>usar el sistema para fines distintos a la operación de la droguería;</li>
          <li>copiar, extraer masivamente, descompilar o intentar vulnerar el servicio;</li>
          <li>cargar contenido ilícito o que infrinja derechos de terceros.</li>
        </ul>
      </Seccion>

      <Seccion n={5} titulo={SECCIONES[4].titulo}>
        <p>
          La información que el sistema muestra depende de lo que las personas registran. <b>Verifica siempre</b> contra
          el producto físico el nombre, la concentración, el lote, la fecha de vencimiento, el registro sanitario y la
          existencia antes de dispensar o ajustar inventario.
        </p>
        <p>
          La responsabilidad profesional por la dispensación, la verificación de fórmulas, el almacenamiento y el
          cumplimiento de la normativa sanitaria colombiana aplicable (por ejemplo, el Decreto 780 de 2016, la
          Resolución 1403 de 2007 y la Resolución 1478 de 2006, según corresponda) recae en el establecimiento y en
          sus profesionales. Los avisos, alertas y cálculos del sistema son una ayuda y no garantizan por sí solos el cumplimiento.
        </p>
      </Seccion>

      <Seccion n={6} titulo={SECCIONES[5].titulo}>
        <p>
          Algunas funciones usan la cámara del dispositivo para leer códigos de barras, lotes y fechas, o para
          reconocer datos de una caja. Para ello, las imágenes pueden enviarse al servidor del servicio y a un proveedor
          de inteligencia artificial (Google, mediante su API Gemini) que las analiza y devuelve texto.
        </p>
        <ul>
          <li>El resultado puede contener errores. <b>Siempre debes revisarlo y confirmarlo</b> antes de guardarlo.</li>
          <li>Toma fotos solo de productos, cajas y etiquetas. Evita que aparezcan personas, documentos o datos de pacientes.</li>
          <li>El servicio puede limitar la cantidad de lecturas por minuto para proteger su disponibilidad.</li>
        </ul>
        <p>El tratamiento de esas imágenes se explica en la Política de privacidad.</p>
      </Seccion>

      <Seccion n={7} titulo={SECCIONES[6].titulo}>
        <p>
          Las operaciones que afectan existencias (entradas, ventas, devoluciones, ajustes, cuarentena) y los registros
          regulatorios (control especial, temperatura y humedad) quedan guardados con la fecha, la hora y la persona que
          los hizo. Estos registros forman parte de la trazabilidad del establecimiento y no se borran desde la
          aplicación; las correcciones se hacen con un nuevo registro que deja constancia. Se conservan durante el
          tiempo que exija la normativa sanitaria, contable y tributaria aplicable.
        </p>
      </Seccion>

      <Seccion n={8} titulo={SECCIONES[7].titulo}>
        <p>
          Procuramos que el servicio esté disponible de forma continua, pero puede interrumpirse por mantenimiento,
          fallas de proveedores de infraestructura o de conexión a internet. La aplicación guarda una copia reciente de
          los datos en el dispositivo para consulta, pero <b>las ventas y los registros se confirman al conectarse al servidor</b>.
        </p>
        <p>
          Se hacen copias de respaldo periódicas y cifradas de la base de datos. Podemos actualizar, mejorar o retirar
          funciones; cuando el cambio sea importante lo informaremos dentro de la aplicación. Estos términos pueden
          modificarse; la versión vigente es la publicada en esta página y el uso posterior a un cambio implica su aceptación.
        </p>
      </Seccion>

      <Seccion n={9} titulo={SECCIONES[8].titulo}>
        <p>
          El software, el diseño, los textos y las marcas de FarmaControl están protegidos por las normas de propiedad
          intelectual y derechos de autor aplicables en Colombia. Se te concede una licencia limitada, no exclusiva e
          intransferible para usar la aplicación mientras seas persona usuaria autorizada. Los datos de inventario,
          ventas y registros que ingreses pertenecen al establecimiento.
        </p>
      </Seccion>

      <Seccion n={10} titulo={SECCIONES[9].titulo}>
        <p>
          En la medida permitida por la ley, el servicio se ofrece «tal cual». El Titular no responde por decisiones
          tomadas con datos erróneos o sin verificar, por pérdidas derivadas de un uso contrario a estos términos, de
          credenciales compartidas o de interrupciones ajenas a su control (por ejemplo, fallas de internet o de
          proveedores). Nada de lo aquí dispuesto limita la responsabilidad que la ley no permita excluir.
        </p>
      </Seccion>

      <Seccion n={11} titulo={SECCIONES[10].titulo}>
        <p>
          El tratamiento de datos personales se rige por la Ley 1581 de 2012 y sus normas reglamentarias, y se explica
          en nuestra <Link to="/privacidad" style={{ color: '#0E8F70' }}>Política de privacidad</Link>.
        </p>
      </Seccion>

      <Seccion n={12} titulo={SECCIONES[11].titulo}>
        <p>
          El Titular puede suspender o cancelar el acceso de una cuenta por incumplimiento de estos términos, uso
          indebido, riesgo de seguridad o cuando termine la relación laboral o contractual de la persona con el
          establecimiento. Los registros hechos permanecen guardados por las razones indicadas en el numeral 7.
        </p>
      </Seccion>

      <Seccion n={13} titulo={SECCIONES[12].titulo}>
        <p>
          Estos términos se rigen por las leyes de la República de Colombia. Los mensajes de datos y las
          confirmaciones electrónicas hechas en la aplicación tienen la validez que reconoce la Ley 527 de 1999.
          Cualquier controversia se intentará resolver primero de forma directa y, de no ser posible, se someterá a los
          jueces competentes de {legal.ciudad}, Colombia.
        </p>
      </Seccion>

      <Seccion n={14} titulo={SECCIONES[13].titulo}>
        <p>
          Para dudas sobre estos términos: <b>{legal.titular}</b>, {legal.direccion}, {legal.ciudad}. Correo:{' '}
          {legal.correo}. Teléfono: {legal.telefono}.
        </p>
      </Seccion>

      <p style={{ fontSize: 12.5, opacity: 0.75 }}>
        Créditos: iconos del inicio «Solar» de 480 Design, licencia{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
      </p>
    </LegalLayout>
  )
}
