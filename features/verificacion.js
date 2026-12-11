// =========================================================================
// ARCHIVO: features/verificacion/verificacion.js
// FUNCIÓN: Módulo independiente para Verificación Oficial de Certificados (ID y QR)
// =========================================================================

let escanerQrInstancia = null;

window.cargarLibreriaQR = function() {
    return new Promise((resolve, reject) => {
        if (window.Html5Qrcode) return resolve();
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("No se pudo cargar el lector de cámara QR."));
        document.head.appendChild(script);
    });
};

window.extraerCodigoCertificadoLimpio = function(textoRaw) {
    if (!textoRaw) return "";
    const decodificado = decodeURIComponent(String(textoRaw)).trim().toUpperCase();
    const match = decodificado.match(/TF26-[A-Z0-9]{4}-[A-Z0-9]{4}/i);
    if (match) return match[0].toUpperCase();
    return decodificado.replace(/^ID:\s*/i, '').trim();
};

window.toggleCamaraQR = async function() {
    const cajaCamara = document.getElementById('caja-camara-qr');
    if (!cajaCamara) return;

    if (cajaCamara.style.display === 'block') {
        await window.detenerCamaraQR();
        return;
    }

    try {
        await window.cargarLibreriaQR();
        cajaCamara.style.display = 'block';

        if (!escanerQrInstancia) {
            escanerQrInstancia = new Html5Qrcode("lector-qr-video");
        }

        await escanerQrInstancia.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 220, height: 220 } },
            async (textoDecodificado) => {
                const codigoExtraido = window.extraerCodigoCertificadoLimpio(textoDecodificado);
                const input = document.getElementById('input-codigo-verificacion');
                if (input) input.value = codigoExtraido;

                await window.detenerCamaraQR();
                window.ejecutarVerificacionCodigo(codigoExtraido);
            },
            () => {}
        );
    } catch (err) {
        console.error("Error al abrir la cámara:", err);
        cajaCamara.style.display = 'none';
        alert("⚠️ No se pudo acceder a la cámara. Asegúrese de otorgar permisos de cámara en el navegador.");
    }
};

window.detenerCamaraQR = async function() {
    const cajaCamara = document.getElementById('caja-camara-qr');
    try {
        if (escanerQrInstancia && escanerQrInstancia.isScanning) {
            await escanerQrInstancia.stop();
        }
    } catch (e) {}
    if (cajaCamara) cajaCamara.style.display = 'none';
};

window.abrirVerificadorCertificados = function(codigoInicial = "") {
    const modal = document.getElementById('pantalla-verificar-certificado');
    if (!modal) return;
    modal.style.display = 'block';

    if (codigoInicial) {
        const codigoLimpio = window.extraerCodigoCertificadoLimpio(codigoInicial);
        const input = document.getElementById('input-codigo-verificacion');
        if (input) input.value = codigoLimpio;
        window.ejecutarVerificacionCodigo(codigoLimpio);
    }
};

window.cerrarVerificadorCertificados = async function() {
    await window.detenerCamaraQR();
    const modal = document.getElementById('pantalla-verificar-certificado');
    if (modal) modal.style.display = 'none';
    if (window.location.search.includes('validar_certificado')) {
        window.history.replaceState({}, document.title, window.location.pathname);
    }
};

window.buscarCertificadoPorID = async function(e) {
    if (e) e.preventDefault();
    await window.detenerCamaraQR();
    const input = document.getElementById('input-codigo-verificacion');
    if (!input) return;
    const codigo = window.extraerCodigoCertificadoLimpio(input.value);
    if (!codigo) return;
    input.value = codigo;
    window.ejecutarVerificacionCodigo(codigo);
};

window.ejecutarVerificacionCodigo = async function(codigoRaw) {
    const cajaResultado = document.getElementById('resultado-verificacion-cert');
    const btn = document.getElementById('btn-verificar-id');
    if (!cajaResultado) return;

    const codigoLimpio = window.extraerCodigoCertificadoLimpio(codigoRaw);
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verificando...'; }

    cajaResultado.innerHTML = `
        <div style="padding: 25px; text-align: center; color: #38bdf8;">
            <i class="fas fa-spinner fa-spin fa-2x"></i>
            <p style="margin-top: 10px; font-weight: bold;">Consultando registro oficial en PostgreSQL...</p>
        </div>
    `;

    try {
        const res = await fetch(`/api/verificar_certificado/${encodeURIComponent(codigoLimpio)}`);
        const data = await res.json();

        if (!res.ok || !data.valido) {
            cajaResultado.innerHTML = `
                <div style="background: rgba(220, 38, 38, 0.12); border: 2px solid #ef4444; border-radius: 12px; padding: 22px; text-align: center;">
                    <i class="fas fa-times-circle" style="font-size: 3rem; color: #ef4444; margin-bottom: 10px; display: block;"></i>
                    <h4 style="color: #fca5a5; margin: 0 0 8px 0; font-size: 1.2rem; text-transform: uppercase;">Certificado No Válido / No Registrado</h4>
                    <p style="color: #e2e8f0; font-size: 0.92rem; margin: 0;">
                        El código <b style="font-family: monospace; color: #fff;">${codigoLimpio}</b> no existe en la base de datos oficial del Instituto de Investigación Interacción Social y Posgrado (I.I.S.P. - UABJB).
                    </p>
                </div>
            `;
        } else {
            const c = data.certificado;
            const fechaEmision = c.fecha_emision ? new Date(c.fecha_emision).toLocaleDateString('es-BO', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Octubre 2026';

            cajaResultado.innerHTML = `
                <div style="background: rgba(16, 185, 129, 0.1); border: 2px solid #10b981; border-radius: 12px; padding: 22px;">
                    <div style="text-align: center; border-bottom: 1px solid rgba(16, 185, 129, 0.3); padding-bottom: 14px; margin-bottom: 15px;">
                        <i class="fas fa-check-circle" style="font-size: 3rem; color: #10b981; margin-bottom: 8px; display: block;"></i>
                        <span style="background: #10b981; color: #041226; padding: 4px 14px; border-radius: 50px; font-size: 0.78rem; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;">
                            ✓ CERTIFICADO AUTÉNTICO Y VERIFICADO
                        </span>
                    </div>

                    <div style="display: grid; gap: 10px; font-size: 0.92rem; color: #e2e8f0;">
                        <div>
                            <span style="color: #94a3b8; font-size: 0.8rem; display: block;">CÓDIGO OFICIAL DE REGISTRO:</span>
                            <strong style="font-family: monospace; font-size: 1.1rem; color: #38bdf8;">${c.codigo_qr}</strong>
                        </div>
                        <div>
                            <span style="color: #94a3b8; font-size: 0.8rem; display: block;">OTORGADO OFICIALMENTE A:</span>
                            <strong style="font-size: 1.15rem; color: #ffffff;">${c.nombre_completo}</strong>
                        </div>
                        <div>
                            <span style="color: #94a3b8; font-size: 0.8rem; display: block;">DISTINCIÓN / CATEGORÍA:</span>
                            <strong style="color: #fde047;">${c.titulo_certificado || ''} — ${c.subtitulo_certificado || ''}</strong>
                        </div>
                        <div style="background: rgba(0,0,0,0.25); padding: 12px; border-radius: 8px; border-left: 3px solid #38bdf8; line-height: 1.45; font-size: 0.88rem;">
                            ${c.detalle_certificado || ''}
                        </div>
                        <div style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); font-size: 0.82rem; color: #94a3b8;">
                            <span><i class="fas fa-map-marker-alt" style="color:#ef4444;"></i> ${c.lugar_evento || 'Campo Ferial Luis Zambrano Ibañez Fexpo Beni – Trinidad'}</span>
                            <span><i class="fas fa-calendar-check" style="color:#10b981;"></i> Emitido: ${fechaEmision}</span>
                        </div>
                    </div>
                </div>
            `;
        }
    } catch (err) {
        cajaResultado.innerHTML = `<div style="color: #ef4444; text-align: center; padding: 15px;">❌ Error de conexión al verificar el código.</div>`;
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-search"></i> Verificar'; }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const codValidar = params.get('validar_certificado');
    if (codValidar) {
        setTimeout(() => {
            window.abrirVerificadorCertificados(codValidar);
        }, 250);
    }
});