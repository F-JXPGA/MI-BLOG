# Configuración de comentarios

## Estructura del proyecto

- `index.html`: página de bienvenida.
- `pages/`: páginas de fotos, información y comentarios.
- `assets/css/`: estilos.
- `assets/js/`: carrusel, comentarios y configuración de Supabase.
- `supabase/`: esquema SQL de la base de datos.

## Configurar Supabase

1. Crea un proyecto en Supabase.
2. Ejecuta `supabase/schema.sql` en el SQL Editor de tu proyecto. Si ya habías ejecutado una versión anterior, vuelve a ejecutar el archivo completo: agrega las tablas de la galería, el bucket de imágenes y sus permisos sin borrar los comentarios ni mensajes.
3. En `assets/js/config.js`, pega la Project URL en `SUPABASE_URL` y la clave `anon`/`publishable` en `SUPABASE_ANON_KEY`.
4. Sirve la carpeta del proyecto con un servidor web local o publícala como sitio estático. No abras las páginas con `file://`.
5. En Supabase → Authentication → Providers → Email, configura la confirmación por correo como prefieras. Si está activada, cada cuenta debe confirmar el correo antes de iniciar sesión.

La primera vez se crea una cuenta con correo, nombre de usuario y contraseña. La misma cuenta funciona para Comentarios y Mensajes. Supabase Auth guarda la sesión persistente en el navegador; la contraseña no se guarda en el código ni en el almacenamiento local de la página. No se usa la IP para identificar el dispositivo, porque puede cambiar o ser compartida. La clave pública es segura para el navegador cuando se usa con las políticas RLS del esquema; nunca uses una clave `service_role` aquí.

Los comentarios son para opiniones sobre la página y admiten respuestas. Los mensajes son publicaciones separadas debajo de las historias y también admiten respuestas entre usuarios. En Mensajes se muestran hasta 10 conversaciones principales por página; usa **Cargar más mensajes** para ver las siguientes. Las respuestas de cada conversación aparecen contraídas con la cantidad indicada y se expanden al abrirlas. El formulario de respuesta aparece directamente bajo la publicación elegida; solo se abre uno a la vez. Las respuestas tienen un enlace al mensaje al que responden. Los textos largos se contraen a dos líneas con la opción de leerlos completos. Ambos se muestran públicamente; para publicar o responder es necesario iniciar sesión. Si el esquema ya estaba instalado, vuelve a ejecutar `supabase/schema.sql` para agregar `parent_id` a los mensajes; los mensajes anteriores se conservan como publicaciones principales.

## Administrar fotos e historias

1. Si aún no tienes cuenta, créala desde el campo para escribir un mensaje y confirma el correo si Supabase lo solicita. También puedes usar una cuenta existente.
2. En Supabase → SQL Editor, ejecuta esta consulta reemplazando el correo por el de tu cuenta:

   ```sql
   update public.profiles as profile
   set is_admin = true
   from auth.users as account
   where profile.user_id = account.id
     and lower(account.email) = lower('TU_CORREO');
   ```

   Comprueba que la consulta indique que actualizó una fila. No compartas tu contraseña ni uses una clave `service_role` en el navegador.
3. Inicia sesión con esa cuenta en la página de Fotos desde el campo de Mensajes. Recarga Fotos si ya estaba abierta. La sección **Administrar galería** solo aparece para tu cuenta de administrador.
4. Desde esa sección puedes subir fotos, cambiar sus textos, eliminarlas, crear historias y escoger/ordenar las fotos que las componen. Los archivos admitidos son JPG, PNG, WebP y GIF, de hasta 10 MB.

Las fotos e historias son visibles públicamente. Solo los usuarios cuya columna `profiles.is_admin` se cambió desde el SQL Editor pueden administrarlas; las políticas RLS también bloquean las operaciones de escritura en la base de datos y el bucket para cualquier otra cuenta. Mantén `is_admin` en `false` para todas las demás cuentas.

## Personalizar la galería

- Las fotos e historias se administran desde la página de Fotos y se guardan en Supabase.
- Puedes guardar tus imágenes en `assets/images/` y usar rutas como `../assets/images/mi-foto.jpg` en el carrusel y las historias.
- En `pages/fotos.html`, cambia también las rutas de la imagen inicial, las portadas de historias y las fechas visibles. Las fechas que aparecen actualmente son de ejemplo.
- El carrusel y las historias permiten cambiar de imagen deslizando horizontalmente en pantallas táctiles. El enlace al final de las historias lleva al libro de comentarios.
