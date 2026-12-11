import hmac
import os
import tempfile
import time
from datetime import date

import streamlit as st
from google import genai
from google.genai import errors, types

TITULO = "Asistente de consultas"
STORE = "chatbot-publico"
MODELO = "gemini-3.8-flash"
RESPALDO = "gemini-3.5-flash-lite"  # si el principal está saturado
MAX_POR_SESION = 20
MAX_POR_DIA = 500  # tope global para cuidar el presupuesto
NO_SE = "No encontré esa información en los documentos cargados."
INSTRUCCIONES = (
    "Respondé en español, claro y breve, usando solamente los documentos. "
    f"Si la respuesta no está en ellos, contestá exactamente: {NO_SE}"
)

st.set_page_config(page_title=TITULO, page_icon="💬")


@st.cache_resource
def conectar():
    client = genai.Client(api_key=st.secrets["GEMINI_API_KEY"])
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
            time.sleep(3)
            op = client.operations.get(op)
        if op.error:
            raise RuntimeError(op.error)
    finally:
        os.remove(tmp.name)


def generar(historial):
    config = types.GenerateContentConfig(
        system_instruction=INSTRUCCIONES,
        tools=[types.Tool(file_search=types.FileSearch(
            file_search_store_names=[store_name]))],
    )
    intentos = [MODELO, MODELO, RESPALDO, RESPALDO]
    for i, modelo in enumerate(intentos):
        try:
            return client.models.generate_content(
                model=modelo, contents=historial, config=config)
        except errors.APIError as e:
            ultimo = i == len(intentos) - 1
            if e.code not in (429, 500, 503) or ultimo:
                raise
            print(f"Reintentando ({modelo}: {e.code})", flush=True)
            time.sleep(2 * (i + 1))


def responder(mensajes):
    historial = [
        types.Content(
            role="user" if m["role"] == "user" else "model",
            parts=[types.Part(text=m["content"])],
        )
        for m in mensajes[-7:]
    ]
    r = generar(historial)
    meta = r.candidates[0].grounding_metadata if r.candidates else None
    chunks = (meta.grounding_chunks if meta else None) or []
    fuentes = sorted({c.retrieved_context.title for c in chunks
                      if c.retrieved_context and c.retrieved_context.title})
    # Sin fuente en los documentos no mostramos la respuesta
    if not fuentes or not r.text:
        print(f"SIN RESPUESTA: {mensajes[-1]['content']}", flush=True)
        return NO_SE
    return f"{r.text}\n\n**Fuentes:** {', '.join(fuentes)}"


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
            for a in archivos:
                with st.spinner(f"Procesando {a.name}..."):
                    try:
                        subir(a)
                        st.success(a.name)
                    except Exception as e:
                        st.error(f"{a.name}: {e}")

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
    with st.chat_message("assistant"), st.spinner("Buscando..."):
        try:
            texto = responder(mensajes)
        except Exception as e:
            mensajes.pop()
            print(f"ERROR: {e}", flush=True)
            st.error("No pude responder ahora. Probá de nuevo.")
            st.stop()
        st.markdown(texto)
    mensajes.append({"role": "assistant", "content": texto})
    st.session_state["usadas"] = st.session_state.get("usadas", 0) + 1
    contador()["n"] += 1
