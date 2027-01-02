import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de privacidad", description: "Qué datos guarda Scrim Maniacos, quién los ve y cómo borrarlos." };

const CORREO = "scrimmaniacos@gmail.com";

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

export default function PrivacidadPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-8 leading-relaxed">
      <header>
        <h1 className="titulo">Política de privacidad</h1>
        <p className="mt-2 text-sm text-suave">Vigente desde el 31 de diciembre de 2026.</p>
      </header>

      <p>Scrim Maniacos es una comunidad de jugadores de Latinoamérica. Aquí explicamos qué datos guardamos, para qué y quién puede verlos.</p>

      <Bloque titulo="Qué datos guardamos">
        <p><b>De tu cuenta de Google, Discord o Twitch:</b> nombre, correo y foto de perfil. Los usamos para crear tu cuenta e iniciar sesión. No vemos tu contraseña ni accedemos a tus mensajes, contactos, servidores o archivos.</p>
        <p><b>Tu contacto de registro:</b> pedimos al menos uno, WhatsApp, Discord o correo, para completar tu cuenta y entrar a las secciones de cada juego. Sirve para contactarte por tu cuenta o por los torneos en los que participas.</p>
        <p><b>Novedades:</b> solo si marcas la casilla, usamos tu contacto de registro y el correo de tu cuenta para avisarte de torneos y noticias de Scrim Maniacos. Guardamos la fecha en que aceptaste. Puedes desmarcarla cuando quieras desde tu perfil.</p>
        <p><b>Lo que tú agregas:</b> nick, foto de perfil si subes una, país, descripción, fichas de juego, equipos, inscripciones, scrims, resultados y las capturas que subes como prueba. El Discord y el WhatsApp de tu perfil público son opcionales.</p>
      </Bloque>

      <Bloque titulo="Quién puede verlos">
        <p><b>Cualquier visitante:</b> tu nombre visible, foto, país, descripción, fichas, equipos, resultados y capturas de las llaves. Al registrarte, tu nombre visible es el de la cuenta con la que entraste; puedes cambiarlo en tu perfil.</p>
        <p><b>Solo usuarios que iniciaron sesión:</b> el Discord y el WhatsApp de tu perfil público, si los agregaste.</p>
        <p><b>Chat de una llave:</b> lo leen los integrantes de los dos equipos, o los dos jugadores, y la administración.</p>
        <p><b>La administración:</b> una lista de las personas registradas con los datos anteriores, la fecha de registro y de la última entrada, para dar permisos y organizar torneos.</p>
        <p><b>Nadie más en la web:</b> tu correo, tu contacto de registro y si aceptaste novedades no se muestran. Solo puede consultarlos el dueño del sitio.</p>
      </Bloque>

      <Bloque titulo="Dónde se guardan">
        <p>Usamos Supabase para la base de datos y el inicio de sesión, con servidores en Estados Unidos, y Vercel para publicar la web. No vendemos tus datos ni los compartimos para publicidad de terceros.</p>
        <p><b>Twitch y Discord:</b> al abrir la página En vivo se cargan el reproductor y el chat de Twitch, que pueden usar sus propias cookies. El enlace al servidor te lleva a Discord. Allí se aplican las políticas de esas empresas.</p>
        <p><b>Asistente de dudas:</b> usa inteligencia artificial. Tu pregunta se envía por Vercel a un proveedor de IA, con la condición de que no la use para entrenar, y nosotros no la guardamos. No le escribas datos personales.</p>
        <p>Usamos cookies propias solo para mantener tu sesión abierta y recordar que completaste tu registro. La zona de práctica guarda tu draft en tu propio navegador.</p>
      </Bloque>

      <Bloque titulo="Cómo cambiar o borrar tus datos">
        <p>Puedes editar tu perfil, cambiar o quitar tu foto y quitar tus fichas cuando quieras. Para borrar tu cuenta y tus datos, escribe a <a href={`mailto:${CORREO}`} className="text-acento hover:underline">{CORREO}</a> desde el correo con el que te registraste.</p>
        <p>También puedes retirar el acceso de Scrim Maniacos desde la configuración de tu cuenta de Google, Discord o Twitch.</p>
      </Bloque>

      <Bloque titulo="Menores de edad">
        <p>Si eres menor de edad, pide permiso a tu madre, padre o tutor antes de registrarte y no publiques tu WhatsApp en tu perfil. Si tienes menos de 14 años, el registro debe completarlo uno de ellos con sus propios datos.</p>
      </Bloque>

      <Bloque titulo="Cambios">
        <p>Si cambiamos esta política, actualizaremos la fecha de esta página.</p>
      </Bloque>
    </article>
  );
}
