import hmac
import os
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import streamlit as st
from google import genai
from google.genai import errors, types

TITULO = "Asistente de consultas"
STORE = "chatbot-publico"
MODELO = st.secrets.get("MODELO", "gemini-3.5-flash-lite")  # se puede cambiar en Secrets
MAX_POR_SESION = 20
MAX_POR_DIA = 500  # tope global para cuidar el presupuesto
PREFIJO_1 = "Buscá en los documentos cargados y respondé esta consulta: "
PREFIJO_2 = (
    "Buscá en los documentos cargados usando palabras clave y sinónimos de esta "
    "consulta (probá más de una búsqueda) y respondé: "
)
NO_SE = "No encontré esa información en los documentos cargados."
INSTRUCCIONES = (
    "Sos el asistente de consultas de la organización dueña de los documentos cargados. "
    "Toda pregunta se refiere a esa organización y a esos documentos, aunque no la nombre "
    "(por ejemplo, 'el teléfono' es el de la organización). "
    "ANTES de responder, SIEMPRE buscá en los documentos. "
    "Respondé en español, claro y breve, usando solamente lo que dicen. "
    f"Si después de buscar no está la respuesta, contestá exactamente: {NO_SE}"
)

st.set_page_config(page_title=TITULO, page_icon="💬")


@st.cache_resource
def conectar():
    client = genai.Client(
        api_key=st.secrets["GEMINI_API_KEY"],
        http_options=types.HttpOptions(timeout=40000),  # corta lo que pase de 40 s
    )
    for store in client.file_search_stores.list():
        if store.display_name == STORE:
            return client, store.name
    store = client.file_search_stores.create(
        config={"display_name": STORE, "embedding_model": "models/gemini-embedding-2"}
    )
    return client, store.name


@st.cache_resource
def contador():
    return {"dia": date.today(), "n": 0}


def hay_cupo():
    c = contador()
    if c["dia"] != date.today():
        c.update(dia=date.today(), n=0)
    usadas = st.session_state.get("usadas", 0)
    return usadas < MAX_POR_SESION and c["n"] < MAX_POR_DIA


def subir(archivo):
    sufijo = os.path.splitext(archivo.name)[1].lower()
    with tempfile.NamedTemporaryFile(delete=False, suffix=sufijo) as tmp:
        tmp.write(archivo.getvalue())
    try:
        op = client.file_search_stores.upload_to_file_search_store(
            file=tmp.name,
            file_search_store_name=store_name,
            config={"display_name": archivo.name},
        )
        while not op.done:
            time.sleep(1)
            op = client.operations.get(op)
        if op.error:
            raise RuntimeError(op.error)
    finally:
        os.remove(tmp.name)


def config_gen(pensar):
    kw = {}
    if pensar:
        kw["thinking_config"] = types.ThinkingConfig(thinking_level="low")
    return types.GenerateContentConfig(
        system_instruction=INSTRUCCIONES,
        max_output_tokens=600,
        tools=[types.Tool(file_search=types.FileSearch(
            file_search_store_names=[store_name], top_k=12))],
        **kw,
    )


def stream_respuesta(historial, fuentes, consultas):
    """Va entregando el texto a medida que llega; junta las fuentes."""
    intentos = [MODELO] * 4  # mismo modelo rápido, con esperas crecientes
    pensar = True
    i = 0
    while i < len(intentos):
        modelo = intentos[i]
        empezo = False
        t0 = time.time()
        primero = None
        try:
            for ch in client.models.generate_content_stream(
                    model=modelo, contents=historial, config=config_gen(pensar)):
                if not ch.candidates:
                    continue
                cand = ch.candidates[0]
                meta = cand.grounding_metadata
                consultas.update(getattr(meta, "retrieval_queries", None) or [])
                for c in (meta.grounding_chunks if meta else None) or []:
                    if c.retrieved_context and c.retrieved_context.title:
                        fuentes.add(c.retrieved_context.title)
                if ch.text:
                    empezo = True
                    if primero is None:
                        primero = time.time() - t0
                    yield ch.text
            print(f"TIEMPO {modelo}: primer texto {primero or 0:.1f}s, "
                  f"total {time.time() - t0:.1f}s", flush=True)
            return
        except errors.APIError as e:
            if empezo:
                raise
            if e.code == 400 and pensar:  # ese modelo no admite ajustar el pensamiento
                pensar = False
                continue
            if e.code not in (429, 500, 503) or i == len(intentos) - 1:
                raise
            print(f"Reintentando ({modelo}: {e.code} a los {time.time() - t0:.1f}s)",
                  flush=True)
            time.sleep((4 if e.code == 429 else 2) * (i + 1))
            i += 1


def historial_de(mensajes, prefijo):
    historial = [
        types.Content(
            role="user" if m["role"] == "user" else "model",
            parts=[types.Part(text=m["content"])],
        )
        for m in mensajes[-5:]
    ]
    # la última consulta lleva una orden explícita de buscar en los documentos
    ultimo = historial[-1].parts[0]
    ultimo.text = f"{prefijo}{ultimo.text}"
    return historial


def panel_admin():
    with st.sidebar:
        st.header("Administrador")
        clave = st.text_input("Contraseña", type="password")
        if not clave:
            return
        if not hmac.compare_digest(clave.encode(), st.secrets["ADMIN_PASSWORD"].encode()):
            st.error("Contraseña incorrecta")
            return

        archivos = st.file_uploader(
            "Cargar archivos",
            type=["pdf", "docx", "txt", "md", "csv", "xlsx", "pptx"],
            accept_multiple_files=True,
        )
        if st.button("Subir", disabled=not archivos):
            def tarea(a):
                try:
                    subir(a)
                    return a.name, None
                except Exception as e:
                    return a.name, e

            with st.spinner("Procesando archivos..."):
                with ThreadPoolExecutor(max_workers=4) as pool:
                    resultados = list(pool.map(tarea, archivos))
            for nombre, err in resultados:
                st.error(f"{nombre}: {err}") if err else st.success(nombre)

        st.subheader("Documentos cargados")
        for doc in client.file_search_stores.documents.list(parent=store_name):
            col1, col2 = st.columns([4, 1])
            col1.write(doc.display_name)
            if col2.button("🗑️", key=doc.name):
                client.file_search_stores.documents.delete(
                    name=doc.name, config={"force": True})
                st.rerun()


client, store_name = conectar()
panel_admin()

st.title(TITULO)
mensajes = st.session_state.setdefault("mensajes", [])
for m in mensajes:
    st.chat_message(m["role"]).markdown(m["content"])

if pregunta := st.chat_input("Escribí tu consulta", max_chars=1000):
    if not hay_cupo():
        st.warning("Se alcanzó el límite de consultas. Probá más tarde.")
        st.stop()
    st.chat_message("user").markdown(pregunta)
    mensajes.append({"role": "user", "content": pregunta})
    with st.chat_message("assistant"):
        lugar = st.empty()
        lugar.markdown("Buscando...")
        def generar_texto(prefijo):
            fuentes, consultas, texto = set(), set(), ""
            for trozo in stream_respuesta(historial_de(mensajes, prefijo), fuentes, consultas):
                texto += trozo
                lugar.markdown(texto + " ▌")
            return texto, fuentes, consultas

        try:
            texto, fuentes, consultas = generar_texto(PREFIJO_1)
            if not fuentes:  # un segundo intento, con otras palabras de búsqueda
                print(f"REINTENTO BUSQUEDA: {pregunta} | CONSULTAS: {sorted(consultas)}", flush=True)
                lugar.markdown("Buscando de nuevo...")
                texto, fuentes, consultas = generar_texto(PREFIJO_2)
        except Exception as e:
            mensajes.pop()
            print(f"ERROR: {e}", flush=True)
            lugar.empty()
            codigo = getattr(e, "code", None)
            if codigo == 429:
                st.warning("Hay muchas consultas en este momento. "
                           "Probá de nuevo en 1 minuto.")
            elif codigo == 503:
                st.warning("El servicio está ocupado. Probá de nuevo en unos segundos.")
            else:
                st.error("No pude responder ahora. Probá de nuevo.")
            st.stop()
        if not fuentes or not texto.strip():
            print(f"SIN RESPUESTA: {pregunta} | TEXTO: {texto[:150]!r} | "
                  f"CONSULTAS: {sorted(consultas)}", flush=True)
            texto = NO_SE
        else:
            texto = f"{texto}\n\n**Fuentes:** {', '.join(sorted(fuentes))}"
        lugar.markdown(texto)
    mensajes.append({"role": "assistant", "content": texto})
    st.session_state["usadas"] = st.session_state.get("usadas", 0) + 1
    contador()["n"] += 1
