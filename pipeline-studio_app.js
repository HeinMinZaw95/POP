/* =====================================================================
           1. PORT TYPES, HELPERS & BUILT-IN SAMPLE ASSET GENERATOR
           ===================================================================== */
        const PORT_TYPES = {
            image: { label: 'Image', fallbackHex: '#EE1C4B' },
            filter: { label: 'Branch', fallbackHex: '#38bdf8' },
            param: { label: 'Params', fallbackHex: '#60a5fa' },
            archive: { label: 'Archive', fallbackHex: '#34d399' }
        };

        function sanitizeHexColor(val, fallback = '#0a0a0a') {
            const str = String(val ?? '').trim();
            return /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/.test(str) ? str : fallback;
        }

        function isPortTypeCompatible(fromType, toType) {
            if (!fromType || !toType) return true;
            if (fromType === toType) return true;
            if (fromType === 'filter' && (toType === 'image' || toType === 'archive')) return true;
            if (fromType === 'image' && toType === 'archive') return true;
            return false;
        }

        function escapeAttr(val) {
            return String(val ?? '')
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }

        function escapeHtml(val) {
            return String(val ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }

        function formatByteSize(bytes) {
            const b = Number(bytes) || 0;
            if (b < 1024) return `${b} B`;
            if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
            return `${(b / (1024 * 1024)).toFixed(2)} MB`;
        }

        function extFromMime(mimeType) {
            if (mimeType === 'image/jpeg') return 'jpg';
            if (mimeType === 'image/webp') return 'webp';
            return 'png';
        }

        function replaceExtension(filename, newExt) {
            const cleanExt = String(newExt || 'png').replace(/^\.+/, '');
            const base = filename && filename.includes('.') ? filename.slice(0, filename.lastIndexOf('.')) : (filename || 'asset');
            return `${base}.${cleanExt}`;
        }

        function isTextInputFocused(target) {
            const active = target || document.activeElement;
            if (!active) return false;
            const tag = (active.tagName || '').toUpperCase();
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
            if (active.isContentEditable) return true;
            return false;
        }

        function canvasToBlobSafe(canvas, mimeType = 'image/png', quality = 0.92, solidBgColor = '') {
            return new Promise((resolve) => {
                try {
                    let target = canvas;
                    const q = Math.max(0.1, Math.min(1, Number(quality) || 0.92));
                    if (solidBgColor || mimeType === 'image/jpeg') {
                        const tmp = document.createElement('canvas');
                        tmp.width = canvas.width;
                        tmp.height = canvas.height;
                        const tctx = tmp.getContext('2d');
                        if (tctx) {
                            tctx.fillStyle = solidBgColor || '#0a0a0a';
                            tctx.fillRect(0, 0, tmp.width, tmp.height);
                            tctx.drawImage(canvas, 0, 0);
                            target = tmp;
                        }
                    }
                    target.toBlob((blob) => {
                        if (blob) {
                            resolve(blob);
                            return;
                        }
                        const dataUrl = target.toDataURL('image/png');
                        const bin = atob(dataUrl.split(',')[1]);
                        const arr = new Uint8Array(bin.length);
                        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                        resolve(new Blob([arr], { type: 'image/png' }));
                    }, mimeType, q);
                } catch (_err) {
                    resolve(new Blob([], { type: 'application/octet-stream' }));
                }
            });
        }

        function createSampleStudioFile(title, subtitle, c1, c2, ringColor, index, w = 1080, h = 1080) {
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) return new File([''], `sample_0${index + 1}.png`, { type: 'image/png' });

            const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            grad.addColorStop(0, c1);
            grad.addColorStop(1, c2);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.save();
            ctx.strokeStyle = ringColor;
            ctx.globalAlpha = 0.28;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(canvas.width * 0.78, canvas.height * 0.24, Math.min(canvas.width, canvas.height) * 0.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            ctx.strokeStyle = 'rgba(238, 28, 75, 0.25)';
            ctx.lineWidth = 3;
            ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
            ctx.font = '700 22px Poppins, sans-serif';
            ctx.fillText(`HEINPOP STUDIO // 0${index + 1}`, 84, 112);

            ctx.fillStyle = '#ffffff';
            ctx.font = '800 62px Poppins, sans-serif';
            ctx.fillText(title, 84, canvas.height * 0.48);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
            ctx.font = '500 26px Poppins, sans-serif';
            ctx.fillText(subtitle, 84, canvas.height * 0.48 + 54);

            const dataUrl = canvas.toDataURL('image/png');
            const bin = atob(dataUrl.split(',')[1]);
            const ab = new ArrayBuffer(bin.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < bin.length; i++) ia[i] = bin.charCodeAt(i);
            return new File([ab], `heinpop_asset_0${index + 1}.png`, { type: 'image/png' });
        }

        let watermarkLogoBase64 = null;
        let activePreviewIndex = 0;
        let pinnedPreviewNodeId = null;
        let previewViewMode = 'split';
        let previewRenderToken = 0;
        let activeSafeZoneMode = 'off';

        let uploadedDesignFiles = [
            createSampleStudioFile('HEINPOP MASTER 01', 'Square 1080×1080', '#1c0b10', '#0a0a0a', '#EE1C4B', 0, 1080, 1080),
            createSampleStudioFile('STUDIO WIDE FRAME', 'Landscape 1440×900', '#16161c', '#050505', '#EE1C4B', 1, 1440, 900),
            createSampleStudioFile('VERTICAL STORY 03', 'Portrait 900×1350', '#1f0b12', '#0a0a0a', '#EE1C4B', 2, 900, 1350)
        ];

        function loadDemoSampleAssets() {
            uploadedDesignFiles = [
                createSampleStudioFile('HEINPOP MASTER 01', 'Square 1080×1080', '#1c0b10', '#0a0a0a', '#EE1C4B', 0, 1080, 1080),
                createSampleStudioFile('STUDIO WIDE FRAME', 'Landscape 1440×900', '#16161c', '#050505', '#EE1C4B', 1, 1440, 900),
                createSampleStudioFile('VERTICAL STORY 03', 'Portrait 900×1350', '#1f0b12', '#0a0a0a', '#EE1C4B', 2, 900, 1350)
            ];
            activePreviewIndex = 0;
            refreshAssetPills();
            refreshAllNodeCards();
            scheduleLivePreview();
            logMessage('> [SAMPLES] Loaded 3 sample studio images.');
        }

        /* =====================================================================
           2. IMAGE PROCESSING & BATCH TRANSFORM FUNCTIONS
           ===================================================================== */
            function loadImageFromFile(file) {
            return new Promise((resolve, reject) => {
                if (!file || !file.type || !file.type.startsWith('image/')) {
                    reject(new Error('Unsupported file type'));
                    return;
                }
                const url = URL.createObjectURL(file);
                const img = new Image();
                img.decoding = 'async';
                img.onload = () => {
                    URL.revokeObjectURL(url);
                    resolve(img);
                };
                img.onerror = () => {
                    URL.revokeObjectURL(url);
                    reject(new Error(`Unable to decode ${file.name}`));
                };
                img.src = url;
            });
        }

        function loadImageFromDataUrl(src) {
            return new Promise((resolve, reject) => {
                if (!src) return reject(new Error('No watermark logo image uploaded'));
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = () => reject(new Error('Invalid watermark logo image'));
                img.src = src;
            });
        }

        async function execResize(file, cfg) {
            const img = await loadImageFromFile(file);
            const w = Math.max(1, parseInt(cfg.width, 10) || img.width);
            const h = Math.max(1, parseInt(cfg.height, 10) || img.height);
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);

            const mime = cfg.fileType || 'image/png';
            const quality = Math.max(0.1, Math.min(1, (parseInt(cfg.quality, 10) || 92) / 100));
            const blob = await canvasToBlobSafe(canvas, mime, quality, mime === 'image/jpeg' ? '#ffffff' : '');
            return new File([blob], replaceExtension(file.name, extFromMime(mime)), { type: blob.type || mime });
        }

        async function execRoundCorner(file, cfg) {
            const img = await loadImageFromFile(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;

            const rawR = Math.max(0, parseFloat(cfg.radius) || 0);
            const rPx = cfg.unit === '%' ? (Math.min(img.width, img.height) * rawR) / 100 : rawR;
            const r = Math.min(rPx, img.width / 2, img.height / 2);

            ctx.beginPath();
            ctx.roundRect(0, 0, img.width, img.height, r);
            ctx.clip();
            ctx.drawImage(img, 0, 0);

            const outMime = file.type === 'image/jpeg' ? 'image/png' : (file.type || 'image/png');
            const outName = file.type === 'image/jpeg' ? replaceExtension(file.name, 'png') : file.name;
            const blob = await canvasToBlobSafe(canvas, outMime, 0.94, '');
            return new File([blob], outName, { type: blob.type || outMime });
        }

        async function execCrop(file, cfg) {
            const img = await loadImageFromFile(file);
            const ratioStr = cfg.aspectRatio || '1:1';
            if (ratioStr === 'free') return file;
            const parts = ratioStr.split(':').map(Number);
            if (parts.length !== 2 || !parts[0] || !parts[1]) return file;

            const targetRatio = parts[0] / parts[1];
            const srcRatio = img.width / Math.max(1, img.height);
            let cW = img.width, cH = img.height, cX = 0, cY = 0;

            if (srcRatio > targetRatio) {
                cW = Math.max(1, Math.round(img.height * targetRatio));
                cX = Math.max(0, Math.round((img.width - cW) / 2));
            } else {
                cH = Math.max(1, Math.round(img.width / targetRatio));
                cY = Math.max(0, Math.round((img.height - cH) / 2));
            }

            const canvas = document.createElement('canvas');
            canvas.width = cW;
            canvas.height = cH;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;
            ctx.drawImage(img, cX, cY, cW, cH, 0, 0, cW, cH);
            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        async function drawFittedImageToCanvas(img, targetW, targetH, fitMode = 'blur-bg', bgHex = '#0a0a0a') {
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) return canvas;

            if (fitMode === 'blur-bg') {
                ctx.save();
                ctx.filter = 'blur(26px) brightness(0.62)';
                const coverScale = Math.max(targetW / img.width, targetH / img.height);
                const bgW = img.width * coverScale;
                const bgH = img.height * coverScale;
                ctx.drawImage(img, (targetW - bgW) / 2, (targetH - bgH) / 2, bgW, bgH);
                ctx.restore();

                const containScale = Math.min(targetW / img.width, targetH / img.height);
                const fgW = img.width * containScale;
                const fgH = img.height * containScale;
                ctx.drawImage(img, (targetW - fgW) / 2, (targetH - fgH) / 2, fgW, fgH);
            } else if (fitMode === 'cover') {
                const coverScale = Math.max(targetW / img.width, targetH / img.height);
                const drawW = img.width * coverScale;
                const drawH = img.height * coverScale;
                ctx.drawImage(img, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
            } else {
                ctx.fillStyle = bgHex || '#0a0a0a';
                ctx.fillRect(0, 0, targetW, targetH);
                const containScale = Math.min(targetW / img.width, targetH / img.height);
                const drawW = img.width * containScale;
                const drawH = img.height * containScale;
                ctx.drawImage(img, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
            }
            return canvas;
        }

        async function execSmartCanvasPreset(file, cfg) {
            const img = await loadImageFromFile(file);
            const presets = {
                ig_square: { w: 1080, h: 1080 },
                story_mobile: { w: 1080, h: 1920 },
                yt_thumb: { w: 1280, h: 720 },
                fb_post: { w: 1200, h: 630 }
            };
            const target = presets[cfg.preset] || presets.ig_square;
            const canvas = await drawFittedImageToCanvas(img, target.w, target.h, cfg.fitMode || 'blur-bg', '#0a0a0a');
            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        async function execAutoAspectSmartFit(file, cfg) {
            const img = await loadImageFromFile(file);
            const ratio = img.width / Math.max(1, img.height);
            let targetW = 1080, targetH = 1080;

            if (cfg.targetMode === 'auto') {
                if (ratio < 0.85) {
                    targetW = 1080;
                    targetH = 1920;
                } else if (ratio > 1.25) {
                    targetW = 1280;
                    targetH = 720;
                } else {
                    targetW = 1080;
                    targetH = 1080;
                }
            } else if (cfg.targetMode === 'portrait_4_5') {
                targetW = 1080;
                targetH = 1350;
            } else if (cfg.targetMode === 'story_9_16') {
                targetW = 1080;
                targetH = 1920;
            } else if (cfg.targetMode === 'wide_16_9') {
                targetW = 1280;
                targetH = 720;
            }

            const canvas = await drawFittedImageToCanvas(img, targetW, targetH, cfg.fitMode || 'blur-bg', cfg.padColor || '#0a0a0a');
            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        const MULTI_EXPORT_SPECS = {
            ig_feed: { folder: 'feed', tag: 'ig_1080x1350', w: 1080, h: 1350 },
            ig_square: { folder: 'feed', tag: 'sq_1080x1080', w: 1080, h: 1080 },
            story_vertical: { folder: 'story', tag: 'story_1080x1920', w: 1080, h: 1920 },
            yt_thumb: { folder: 'banner', tag: 'wide_1280x720', w: 1280, h: 720 },
            linkedin_post: { folder: 'linkedin', tag: 'li_1200x627', w: 1200, h: 627 }
        };

        async function execPlatformMultiExport(file, cfg) {
            const img = await loadImageFromFile(file);
            const selectedKeys = Array.isArray(cfg.platforms) && cfg.platforms.length
                ? cfg.platforms.filter((k) => MULTI_EXPORT_SPECS[k])
                : ['ig_square', 'story_vertical', 'yt_thumb'];

            const lastDot = file.name.lastIndexOf('.');
            const baseName = lastDot !== -1 ? file.name.slice(0, lastDot) : file.name;
            const mime = cfg.format || 'image/jpeg';
            const ext = extFromMime(mime);
            const quality = Math.max(0.1, Math.min(1, (parseInt(cfg.quality, 10) || 88) / 100));

            const generated = [];
            for (const key of selectedKeys) {
                const spec = MULTI_EXPORT_SPECS[key];
                const canvas = await drawFittedImageToCanvas(img, spec.w, spec.h, cfg.fitMode || 'blur-bg', '#0a0a0a');
                const blob = await canvasToBlobSafe(canvas, mime, quality, mime === 'image/jpeg' ? '#0a0a0a' : '');
                const outFile = new File([blob], `${baseName}_${spec.tag}.${ext}`, { type: blob.type || mime });
                outFile._archiveFolder = `${spec.folder}/${outFile.name}`;
                generated.push(outFile);
            }
            return generated;
        }

        function computeAnchorCoordinates(pos, imgW, imgH, boxW, boxH, pad) {
            const [vAlign, hAlign] = String(pos || 'bottom-right').split('-');
            let x = pad, y = pad;
            if (hAlign === 'center') x = (imgW - boxW) / 2;
            else if (hAlign === 'right') x = imgW - boxW - pad;

            if (vAlign === 'center') y = (imgH - boxH) / 2;
            else if (vAlign === 'bottom') y = imgH - boxH - pad;

            return {
                x: Math.max(pad, Math.min(Math.max(pad, imgW - boxW - pad), x)),
                y: Math.max(pad, Math.min(Math.max(pad, imgH - boxH - pad), y))
            };
        }

        async function execWatermark(file, cfg, logoDataUrl) {
            const img = await loadImageFromFile(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;
            ctx.drawImage(img, 0, 0);

            const alpha = Math.max(0, Math.min(1, (parseFloat(cfg.opacity) ?? 85) / 100));
            const pad = Math.max(0, parseInt(cfg.padding, 10) || 32);

            if (cfg.wmType === 'image') {
                const logoImg = await loadImageFromDataUrl(logoDataUrl);
                const scaleFactor = Math.max(0.05, Math.min(0.85, (parseFloat(cfg.logoScale) || 22) / 100));
                const logoW = img.width * scaleFactor;
                const logoH = (logoImg.height / Math.max(1, logoImg.width)) * logoW;
                const coords = computeAnchorCoordinates(cfg.position, img.width, img.height, logoW, logoH, pad);
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.drawImage(logoImg, coords.x, coords.y, logoW, logoH);
                ctx.restore();
            } else {
                const text = String(cfg.text ?? '');
                if (!text.trim()) return file;
                const fontSize = Math.max(10, parseInt(cfg.fontSize, 10) || 32);
                const fontFamily = cfg.fontStyle || 'Poppins, sans-serif';
                ctx.save();
                ctx.font = `700 ${fontSize}px ${fontFamily}`;
                const boxW = ctx.measureText(text).width;
                const boxH = fontSize * 1.15;
                const coords = computeAnchorCoordinates(cfg.position, img.width, img.height, boxW, boxH, pad);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = cfg.fontColor || '#ffffff';
                ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
                ctx.shadowBlur = 8;
                ctx.textBaseline = 'top';
                ctx.fillText(text, coords.x, coords.y);
                ctx.restore();
            }

            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        async function execCaptionOverlay(file, cfg) {
            const img = await loadImageFromFile(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;
            ctx.drawImage(img, 0, 0);

            const headline = String(cfg.headline ?? '').trim();
            const badge = String(cfg.badge ?? '').trim();
            if (!headline && !badge) return file;

            const fontSize = Math.max(14, parseInt(cfg.fontSize, 10) || 38);
            const padX = Math.round(fontSize * 0.65);
            const padY = Math.round(fontSize * 0.42);
            const margin = Math.max(20, Math.round(Math.min(img.width, img.height) * 0.05));

            ctx.save();
            ctx.font = `800 ${fontSize}px Poppins, 'Noto Sans Myanmar', sans-serif`;
            const displayLabel = badge && headline ? `[${badge}] ${headline}` : (headline || badge);
            const textMetrics = ctx.measureText(displayLabel);
            const boxW = Math.min(img.width - margin * 2, textMetrics.width + padX * 2);
            const boxH = fontSize * 1.25 + padY * 2;

            let x = margin;
            let y = img.height - boxH - margin;
            if (cfg.position === 'top') y = margin;
            else if (cfg.position === 'center') {
                x = (img.width - boxW) / 2;
                y = (img.height - boxH) / 2;
            }

            ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
            ctx.shadowBlur = 14;
            ctx.shadowOffsetY = 5;

            ctx.fillStyle = cfg.pillBgColor || '#EE1C4B';
            ctx.beginPath();
            ctx.roundRect(x, y, boxW, boxH, Math.min(18, boxH / 2));
            ctx.fill();

            ctx.shadowColor = 'transparent';
            ctx.fillStyle = cfg.textColor || '#ffffff';
            ctx.textBaseline = 'middle';
            ctx.fillText(displayLabel, x + padX, y + boxH / 2, Math.max(10, boxW - padX * 2));
            ctx.restore();

            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        async function execBorderAndShadow(file, cfg) {
            const img = await loadImageFromFile(file);
            const pad = Math.max(0, parseInt(cfg.padding, 10) || 32);
            const borderW = Math.max(0, parseInt(cfg.borderWidth, 10) || 4);
            const blur = Math.max(0, parseInt(cfg.shadowBlur, 10) || 24);
            const extra = pad + borderW + Math.ceil(blur * 0.65);

            const canvas = document.createElement('canvas');
            canvas.width = img.width + extra * 2;
            canvas.height = img.height + extra * 2;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
            ctx.shadowBlur = blur;
            ctx.shadowOffsetY = Math.round(blur * 0.35);
            ctx.fillStyle = cfg.borderColor || '#EE1C4B';
            ctx.fillRect(extra - borderW, extra - borderW, img.width + borderW * 2, img.height + borderW * 2);
            ctx.restore();

            if (borderW > 0) {
                ctx.fillStyle = cfg.borderColor || '#EE1C4B';
                ctx.fillRect(extra - borderW, extra - borderW, img.width + borderW * 2, img.height + borderW * 2);
            }
            ctx.drawImage(img, extra, extra);

            const blob = await canvasToBlobSafe(canvas, 'image/png', 0.94, '');
            return new File([blob], replaceExtension(file.name, 'png'), { type: 'image/png' });
        }

        async function execColorFilter(file, cfg) {
            const img = await loadImageFromFile(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;

            const brightness = parseFloat(cfg.brightness ?? 100);
            const contrast = parseFloat(cfg.contrast ?? 100);
            const saturation = parseFloat(cfg.saturation ?? 100);
            const filters = [
                `brightness(${brightness}%)`,
                `contrast(${contrast}%)`,
                `saturate(${saturation}%)`
            ];
            if (cfg.filterMode === 'grayscale') filters.push('grayscale(100%)');
            if (cfg.filterMode === 'sepia') filters.push('sepia(100%)');

            ctx.filter = filters.join(' ');
            ctx.drawImage(img, 0, 0);
            ctx.filter = 'none';

            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        function hexToRgb(hex) {
            const clean = String(hex || '#000000').replace('#', '');
            const full = clean.length === 3
                ? clean.split('').map((c) => c + c).join('')
                : clean.padEnd(6, '0').slice(0, 6);
            const num = parseInt(full, 16);
            return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
        }

        async function execDuotonePreset(file, cfg) {
            const img = await loadImageFromFile(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;
            ctx.drawImage(img, 0, 0);

            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const d = imgData.data;
            const primaryRgb = hexToRgb(cfg.primaryColor || '#121218');
            const secondaryRgb = hexToRgb(cfg.secondaryColor || '#EE1C4B');
            const mix = Math.max(0, Math.min(1, (parseFloat(cfg.intensity) ?? 80) / 100));

            for (let i = 0; i < d.length; i += 4) {
                const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
                const duoR = primaryRgb.r + (secondaryRgb.r - primaryRgb.r) * lum;
                const duoG = primaryRgb.g + (secondaryRgb.g - primaryRgb.g) * lum;
                const duoB = primaryRgb.b + (secondaryRgb.b - primaryRgb.b) * lum;
                d[i] = Math.round(d[i] * (1 - mix) + duoR * mix);
                d[i + 1] = Math.round(d[i + 1] * (1 - mix) + duoG * mix);
                d[i + 2] = Math.round(d[i + 2] * (1 - mix) + duoB * mix);
            }
            ctx.putImageData(imgData, 0, 0);

            const vig = Math.max(0, Math.min(1, (parseFloat(cfg.vignette) ?? 25) / 100));
            if (vig > 0) {
                const cx = canvas.width / 2, cy = canvas.height / 2;
                const radius = Math.hypot(cx, cy);
                const grad = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
                grad.addColorStop(0, 'rgba(0,0,0,0)');
                grad.addColorStop(1, `rgba(0,0,0,${(vig * 0.85).toFixed(2)})`);
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }

            const blob = await canvasToBlobSafe(canvas, file.type || 'image/png', 0.92, '');
            return new File([blob], file.name, { type: blob.type || file.type });
        }

        function matchesBranchFilter(img, cfg, branchPort = 'true') {
            const mode = cfg.filterCriteria || 'all';
            const minW = Math.max(0, parseInt(cfg.minWidth, 10) || 0);
            const passesMinW = img.width >= minW;
            const ratio = img.width / Math.max(1, img.height);

            let isTrue = passesMinW;
            if (mode === 'portrait') isTrue = passesMinW && ratio < 0.92;
            else if (mode === 'landscape') isTrue = passesMinW && ratio > 1.08;
            else if (mode === 'square') isTrue = passesMinW && ratio >= 0.92 && ratio <= 1.08;

            if (branchPort === 'false') return !isTrue;
            if (branchPort === 'portrait') return passesMinW && ratio < 0.92;
            if (branchPort === 'landscape') return passesMinW && ratio > 1.08;
            if (branchPort === 'square') return passesMinW && ratio >= 0.92 && ratio <= 1.08;
            return isTrue;
        }

        async function execFilterBranch(files, cfg, branchPort = 'true') {
            if (!Array.isArray(files) || !files.length) return [];
            const matched = [];
            for (const f of files) {
                if (!f.type.startsWith('image/')) {
                    if (branchPort === 'true' || branchPort === 'all') matched.push(f);
                    continue;
                }
                try {
                    const img = await loadImageFromFile(f);
                    if (matchesBranchFilter(img, cfg, branchPort)) matched.push(f);
                } catch (_e) {
                    if (branchPort === 'false') matched.push(f);
                }
            }
            return matched;
        }

        async function execSmartBatchRename(file, cfg, index = 0) {
            const lastDot = file.name.lastIndexOf('.');
            const origBase = lastDot !== -1 ? file.name.slice(0, lastDot) : file.name;
            const ext = lastDot !== -1 ? file.name.slice(lastDot + 1) : '';
            const todayStr = new Date().toISOString().slice(0, 10);

            let tpl = String(cfg.template ?? '{name}_{index:001}_{date}_{w}x{h}');
            tpl = tpl.replace(/\{index:(\d+)\}/gi, (_m, padStr) => {
                const width = Math.max(1, Math.min(8, padStr.length));
                return String(index + 1).padStart(width, '0');
            });

            let w = 0, h = 0;
            if (file.type.startsWith('image/') && /\{w\}|\{h\}/i.test(tpl)) {
                try {
                    const img = await loadImageFromFile(file);
                    w = img.width;
                    h = img.height;
                } catch (_e) { /* ignore */ }
            }

            const outBase = tpl
                .replace(/\{name\}/gi, origBase)
                .replace(/\{index\}/gi, String(index + 1))
                .replace(/\{date\}/gi, todayStr)
                .replace(/\{w\}/gi, String(w))
                .replace(/\{h\}/gi, String(h))
                .replace(/\{ext\}/gi, ext);

            const renamed = new File([file], ext ? `${outBase}.${ext}` : outBase, { type: file.type });
            if (file._archiveFolder) {
                const slashIdx = file._archiveFolder.lastIndexOf('/');
                renamed._archiveFolder = slashIdx !== -1
                    ? `${file._archiveFolder.slice(0, slashIdx)}/${renamed.name}`
                    : renamed.name;
            }
            return renamed;
        }

        async function execLegacyFileRename(file, cfg) {
            const lastDot = file.name.lastIndexOf('.');
            const base = lastDot !== -1 ? file.name.slice(0, lastDot) : file.name;
            const ext = lastDot !== -1 ? file.name.slice(lastDot) : '';
            const outName = `${cfg.prefix || ''}${base}${cfg.suffix || ''}${ext}`;
            const renamed = new File([file], outName, { type: file.type });
            if (file._archiveFolder) {
                const slashIdx = file._archiveFolder.lastIndexOf('/');
                renamed._archiveFolder = slashIdx !== -1
                    ? `${file._archiveFolder.slice(0, slashIdx)}/${renamed.name}`
                    : renamed.name;
            }
            return renamed;
        }

        async function execCompressionOptimizer(file, cfg) {
            const img = await loadImageFromFile(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;

            const mime = cfg.format || 'image/jpeg';
            const quality = Math.max(0.1, Math.min(1, (parseInt(cfg.quality, 10) || 82) / 100));
            const solidBg = cfg.stripAlpha ? (cfg.bgColor || '#ffffff') : '';
            ctx.drawImage(img, 0, 0);
            const blob = await canvasToBlobSafe(canvas, mime, quality, solidBg);
            const outName = replaceExtension(file.name, extFromMime(mime));
            const outFile = new File([blob], outName, { type: blob.type || mime });
            if (file._archiveFolder) {
                const slashIdx = file._archiveFolder.lastIndexOf('/');
                outFile._archiveFolder = slashIdx !== -1
                    ? `${file._archiveFolder.slice(0, slashIdx)}/${outFile.name}`
                    : outFile.name;
            }
            return outFile;
        }

        async function execContactSheet(files, cfg) {
            const imageFiles = (files || []).filter((f) => f.type.startsWith('image/'));
            if (!imageFiles.length) return files || [];

            const cols = Math.max(2, Math.min(4, parseInt(cfg.cols, 10) || 2));
            const rows = Math.max(1, Math.ceil(imageFiles.length / cols));
            const gap = Math.max(0, parseInt(cfg.gap, 10) || 16);
            const cellW = 480, cellH = 480;
            const totalW = cols * cellW + (cols + 1) * gap;
            const totalH = rows * cellH + (rows + 1) * gap;

            const canvas = document.createElement('canvas');
            canvas.width = totalW;
            canvas.height = totalH;
            const ctx = canvas.getContext('2d');
            if (!ctx) return files;

            ctx.fillStyle = cfg.bgColor || '#050505';
            ctx.fillRect(0, 0, totalW, totalH);

            for (let i = 0; i < imageFiles.length; i++) {
                try {
                    const img = await loadImageFromFile(imageFiles[i]);
                    const r = Math.floor(i / cols);
                    const c = i % cols;
                    const x = gap + c * (cellW + gap);
                    const y = gap + r * (cellH + gap);
                    const sc = Math.min(cellW / img.width, cellH / img.height);
                    const dw = img.width * sc, dh = img.height * sc;
                    ctx.drawImage(img, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
                } catch (_e) { /* skip */ }
            }

            const blob = await canvasToBlobSafe(canvas, 'image/png', 0.92, cfg.bgColor || '#050505');
            return [new File([blob], `contact_sheet_${cols}col.png`, { type: 'image/png' })];
        }

        /* =====================================================================
           3. IMAGE STUDIO NODE REGISTRY (IMAGE NODES & CUSTOM GROUPS ONLY)
           ===================================================================== */
        const nodeRegistry = {
            'Asset Upload': {
                category: 'Triggers',
                icon: 'folder_open',
                inputs: [],
                outputs: [{ id: 'out', label: 'Assets', type: 'image' }],
                defaultConfig: { assetFolder: 'heinpop_assets', muted: false },
                renderInline: (nodeId, _cfg) => `
                    <input type="file" multiple accept="image/*" style="width:100%; font-size:0.61rem;" onchange="handleAssetUpload('${nodeId}', this)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Upload Batch Images</label>
                    <input type="file" multiple accept="image/*" class="config-input" onchange="handleAssetUpload('${nodeId}', this)" style="padding:0.26rem; cursor:pointer;">
                    <label class="field-label">Batch Folder Tag</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.assetFolder)}" oninput="updateNodeConfig('${nodeId}', 'assetFolder', this.value)">
                `
            },
            'Image Resize': {
                category: 'Transform',
                icon: 'photo_size_select_large',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { width: '1080', height: '1080', fileType: 'image/png', quality: '92', muted: false },
                renderInline: (nodeId, cfg) => `
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">W</span>
                    <input type="number" class="inline-mini-input" value="${escapeAttr(cfg.width)}" oninput="updateNodeConfig('${nodeId}', 'width', this.value)">
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">H</span>
                    <input type="number" class="inline-mini-input" value="${escapeAttr(cfg.height)}" oninput="updateNodeConfig('${nodeId}', 'height', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <div style="display:flex; gap:0.35rem;">
                        <div style="flex:1;">
                            <label class="field-label">Width (px)</label>
                            <input type="number" class="config-input" value="${escapeAttr(cfg.width)}" oninput="updateNodeConfig('${nodeId}', 'width', this.value)">
                        </div>
                        <div style="flex:1;">
                            <label class="field-label">Height (px)</label>
                            <input type="number" class="config-input" value="${escapeAttr(cfg.height)}" oninput="updateNodeConfig('${nodeId}', 'height', this.value)">
                        </div>
                    </div>
                    <label class="field-label">Format</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'fileType', this.value)">
                        <option value="image/png" ${cfg.fileType === 'image/png' ? 'selected' : ''}>PNG</option>
                        <option value="image/jpeg" ${cfg.fileType === 'image/jpeg' ? 'selected' : ''}>JPEG</option>
                        <option value="image/webp" ${cfg.fileType === 'image/webp' ? 'selected' : ''}>WebP</option>
                    </select>
                    <label class="field-label">Quality (${escapeAttr(cfg.quality)}%)</label>
                    <input type="range" min="10" max="100" value="${escapeAttr(cfg.quality)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'quality', this.value); renderConfigPanel('${nodeId}');">
                `
            },
            'Round Corner': {
                category: 'Transform',
                icon: 'rounded_corner',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { radius: '32', unit: 'px', muted: false },
                renderInline: (nodeId, cfg) => `
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">R</span>
                    <input type="number" min="0" class="inline-mini-input" value="${escapeAttr(cfg.radius)}" oninput="updateNodeConfig('${nodeId}', 'radius', this.value)">
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'unit', this.value)">
                        <option value="px" ${cfg.unit === 'px' ? 'selected' : ''}>px</option>
                        <option value="%" ${cfg.unit === '%' ? 'selected' : ''}>%</option>
                    </select>
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Radius</label>
                    <input type="number" min="0" class="config-input" value="${escapeAttr(cfg.radius)}" oninput="updateNodeConfig('${nodeId}', 'radius', this.value)">
                    <label class="field-label">Unit</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'unit', this.value)">
                        <option value="px" ${cfg.unit === 'px' ? 'selected' : ''}>Pixels (px)</option>
                        <option value="%" ${cfg.unit === '%' ? 'selected' : ''}>Percentage (%)</option>
                    </select>
                `
            },
            'Image Crop': {
                category: 'Transform',
                icon: 'crop',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { aspectRatio: '1:1', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'aspectRatio', this.value)">
                        <option value="1:1" ${cfg.aspectRatio === '1:1' ? 'selected' : ''}>1:1</option>
                        <option value="16:9" ${cfg.aspectRatio === '16:9' ? 'selected' : ''}>16:9</option>
                        <option value="4:5" ${cfg.aspectRatio === '4:5' ? 'selected' : ''}>4:5</option>
                        <option value="3:2" ${cfg.aspectRatio === '3:2' ? 'selected' : ''}>3:2</option>
                    </select>
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Aspect Ratio</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'aspectRatio', this.value); refreshNodeCard('${nodeId}');">
                        <option value="1:1" ${cfg.aspectRatio === '1:1' ? 'selected' : ''}>1:1 (Square)</option>
                        <option value="16:9" ${cfg.aspectRatio === '16:9' ? 'selected' : ''}>16:9 (Widescreen)</option>
                        <option value="4:5" ${cfg.aspectRatio === '4:5' ? 'selected' : ''}>4:5 (Portrait)</option>
                        <option value="3:2" ${cfg.aspectRatio === '3:2' ? 'selected' : ''}>3:2 (Classic)</option>
                    </select>
                `
            },
            'Smart Canvas': {
                category: 'Social & Marketing',
                icon: 'aspect_ratio',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Canvas', type: 'image' }],
                defaultConfig: { preset: 'ig_square', fitMode: 'blur-bg', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'preset', this.value)">
                        <option value="ig_square" ${cfg.preset === 'ig_square' ? 'selected' : ''}>IG 1080×1080</option>
                        <option value="story_mobile" ${cfg.preset === 'story_mobile' ? 'selected' : ''}>Vertical 1080×1920</option>
                        <option value="yt_thumb" ${cfg.preset === 'yt_thumb' ? 'selected' : ''}>Wide 1280×720</option>
                        <option value="fb_post" ${cfg.preset === 'fb_post' ? 'selected' : ''}>Social 1200×630</option>
                    </select>
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'fitMode', this.value)">
                        <option value="blur-bg" ${cfg.fitMode === 'blur-bg' ? 'selected' : ''}>blur-bg</option>
                        <option value="cover" ${cfg.fitMode === 'cover' ? 'selected' : ''}>cover</option>
                        <option value="contain" ${cfg.fitMode === 'contain' ? 'selected' : ''}>contain</option>
                    </select>
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Canvas Preset</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'preset', this.value); refreshNodeCard('${nodeId}');">
                        <option value="ig_square" ${cfg.preset === 'ig_square' ? 'selected' : ''}>Instagram Square (1080×1080)</option>
                        <option value="story_mobile" ${cfg.preset === 'story_mobile' ? 'selected' : ''}>Vertical Story (1080×1920)</option>
                        <option value="yt_thumb" ${cfg.preset === 'yt_thumb' ? 'selected' : ''}>Widescreen Banner (1280×720)</option>
                        <option value="fb_post" ${cfg.preset === 'fb_post' ? 'selected' : ''}>Social Post (1200×630)</option>
                    </select>
                    <label class="field-label">Fit Mode</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'fitMode', this.value); refreshNodeCard('${nodeId}');">
                        <option value="blur-bg" ${cfg.fitMode === 'blur-bg' ? 'selected' : ''}>blur-bg</option>
                        <option value="cover" ${cfg.fitMode === 'cover' ? 'selected' : ''}>cover</option>
                        <option value="contain" ${cfg.fitMode === 'contain' ? 'selected' : ''}>contain</option>
                    </select>
                `
            },
            'Auto Aspect Fit': {
                category: 'Social & Marketing',
                icon: 'auto_awesome_mosaic',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Fitted', type: 'image' }],
                defaultConfig: { targetMode: 'auto', fitMode: 'blur-bg', padColor: '#0a0a0a', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'targetMode', this.value)">
                        <option value="auto" ${cfg.targetMode === 'auto' ? 'selected' : ''}>Auto Ratio</option>
                        <option value="portrait_4_5" ${cfg.targetMode === 'portrait_4_5' ? 'selected' : ''}>4:5</option>
                        <option value="story_9_16" ${cfg.targetMode === 'story_9_16' ? 'selected' : ''}>9:16</option>
                        <option value="wide_16_9" ${cfg.targetMode === 'wide_16_9' ? 'selected' : ''}>16:9</option>
                    </select>
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'fitMode', this.value)">
                        <option value="blur-bg" ${cfg.fitMode === 'blur-bg' ? 'selected' : ''}>blur-bg</option>
                        <option value="cover" ${cfg.fitMode === 'cover' ? 'selected' : ''}>cover</option>
                        <option value="contain" ${cfg.fitMode === 'contain' ? 'selected' : ''}>contain</option>
                    </select>
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Orientation Rule</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'targetMode', this.value); refreshNodeCard('${nodeId}');">
                        <option value="auto" ${cfg.targetMode === 'auto' ? 'selected' : ''}>Auto (Portrait→9:16, Wide→16:9, Sq→1:1)</option>
                        <option value="portrait_4_5" ${cfg.targetMode === 'portrait_4_5' ? 'selected' : ''}>Portrait Feed (1080×1350)</option>
                        <option value="story_9_16" ${cfg.targetMode === 'story_9_16' ? 'selected' : ''}>Vertical Story (1080×1920)</option>
                        <option value="wide_16_9" ${cfg.targetMode === 'wide_16_9' ? 'selected' : ''}>Widescreen (1280×720)</option>
                    </select>
                    <label class="field-label">Smart Fit Strategy</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'fitMode', this.value); refreshNodeCard('${nodeId}');">
                        <option value="blur-bg" ${cfg.fitMode === 'blur-bg' ? 'selected' : ''}>Smart Blur Fill</option>
                        <option value="cover" ${cfg.fitMode === 'cover' ? 'selected' : ''}>Center Cover Crop</option>
                        <option value="contain" ${cfg.fitMode === 'contain' ? 'selected' : ''}>Solid Pad Fit</option>
                    </select>
                    <label class="field-label">Pad Color</label>
                    <input type="color" class="config-input" value="${escapeAttr(cfg.padColor)}" oninput="updateNodeConfig('${nodeId}', 'padColor', this.value)" style="height:28px; padding:2px;">
                `
            },
            'Platform Multi-Export': {
                category: 'Social & Marketing',
                icon: 'ios_share',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Multi-Pack', type: 'image' }],
                defaultConfig: {
                    platforms: ['ig_square', 'story_vertical', 'yt_thumb'],
                    fitMode: 'blur-bg',
                    format: 'image/jpeg',
                    quality: '88',
                    muted: false
                },
                renderInline: (nodeId, cfg) => {
                    const count = Array.isArray(cfg.platforms) ? cfg.platforms.length : 0;
                    return `
                        <span class="mono" style="font-size:0.61rem; color:var(--accent); font-weight:700;">${count} sizes</span>
                        <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'fitMode', this.value)">
                            <option value="blur-bg" ${cfg.fitMode === 'blur-bg' ? 'selected' : ''}>blur-bg</option>
                            <option value="cover" ${cfg.fitMode === 'cover' ? 'selected' : ''}>cover</option>
                            <option value="contain" ${cfg.fitMode === 'contain' ? 'selected' : ''}>contain</option>
                        </select>
                    `;
                },
                renderUI: (nodeId, cfg) => {
                    const active = Array.isArray(cfg.platforms) ? cfg.platforms : [];
                    const specs = [
                        { key: 'ig_square', label: 'Feed 1:1 (1080×1080)' },
                        { key: 'ig_feed', label: 'Feed 4:5 (1080×1350)' },
                        { key: 'story_vertical', label: 'Story 9:16 (1080×1920)' },
                        { key: 'yt_thumb', label: 'Banner 16:9 (1280×720)' },
                        { key: 'linkedin_post', label: 'LinkedIn (1200×627)' }
                    ];
                    const checksHtml = specs.map((s) => `
                        <label class="inline-check" style="margin-bottom:0.12rem;">
                            <input type="checkbox" ${active.includes(s.key) ? 'checked' : ''} onchange="toggleMultiExportPlatform('${nodeId}', '${s.key}', this.checked)">
                            <span style="font-size:0.63rem;">${escapeHtml(s.label)}</span>
                        </label>
                    `).join('');

                    return `
                        <label class="field-label">Target Platforms &amp; Folders</label>
                        <div class="platform-grid-checks">${checksHtml}</div>
                        <label class="field-label">Fit Mode</label>
                        <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'fitMode', this.value); refreshNodeCard('${nodeId}');">
                            <option value="blur-bg" ${cfg.fitMode === 'blur-bg' ? 'selected' : ''}>Smart Blur Fill</option>
                            <option value="cover" ${cfg.fitMode === 'cover' ? 'selected' : ''}>Cover Crop</option>
                            <option value="contain" ${cfg.fitMode === 'contain' ? 'selected' : ''}>Contain Pad</option>
                        </select>
                        <label class="field-label">Output Format</label>
                        <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'format', this.value)">
                            <option value="image/jpeg" ${cfg.format === 'image/jpeg' ? 'selected' : ''}>JPEG</option>
                            <option value="image/webp" ${cfg.format === 'image/webp' ? 'selected' : ''}>WebP</option>
                            <option value="image/png" ${cfg.format === 'image/png' ? 'selected' : ''}>PNG</option>
                        </select>
                    `;
                }
            },
            'Watermark': {
                category: 'Overlay & Style',
                icon: 'branding_watermark',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: {
                    wmType: 'text',
                    text: 'HEINPOP',
                    fontStyle: 'Poppins',
                    fontSize: '32',
                    fontColor: '#ffffff',
                    logoScale: '22',
                    position: 'bottom-right',
                    padding: '32',
                    opacity: '85',
                    muted: false
                },
                renderInline: (nodeId, cfg) => `
                    <input type="color" class="inline-color-dot" value="${escapeAttr(cfg.fontColor)}" oninput="updateNodeConfig('${nodeId}', 'fontColor', this.value)">
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">α</span>
                    <input type="number" min="0" max="100" class="inline-mini-input" value="${escapeAttr(cfg.opacity)}" oninput="updateNodeConfig('${nodeId}', 'opacity', this.value)">
                    <span class="mono" style="font-size:0.6rem; color:var(--text-deep-muted);">${escapeHtml(cfg.position)}</span>
                `,
                renderUI: (nodeId, cfg) => {
                    const cells = [
                        { id: 'top-left', icon: 'north_west' },
                        { id: 'top-center', icon: 'north' },
                        { id: 'top-right', icon: 'north_east' },
                        { id: 'center-left', icon: 'west' },
                        { id: 'center-center', icon: 'adjust' },
                        { id: 'center-right', icon: 'east' },
                        { id: 'bottom-left', icon: 'south_west' },
                        { id: 'bottom-center', icon: 'south' },
                        { id: 'bottom-right', icon: 'south_east' }
                    ];
                    let gridHtml = `<label class="field-label">9-Grid Position</label><div class="position-grid-container">`;
                    for (const c of cells) {
                        gridHtml += `<div class="pos-cell ${cfg.position === c.id ? 'active' : ''}" onclick="updateWatermarkPosition('${nodeId}', '${c.id}')"><span class="material-symbols-outlined">${c.icon}</span></div>`;
                    }
                    gridHtml += `</div>`;

                    return `
                        <label class="field-label">Watermark Type</label>
                        <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'wmType', this.value); renderConfigPanel('${nodeId}');">
                            <option value="text" ${cfg.wmType === 'text' ? 'selected' : ''}>Text</option>
                            <option value="image" ${cfg.wmType === 'image' ? 'selected' : ''}>Image Logo</option>
                        </select>
                        ${cfg.wmType === 'text' ? `
                            <label class="field-label">Watermark Text</label>
                            <input type="text" class="config-input" value="${escapeAttr(cfg.text)}" oninput="updateNodeConfig('${nodeId}', 'text', this.value)">
                            <label class="field-label">Font Family</label>
                            <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'fontStyle', this.value)">
                                <option value="Poppins" ${cfg.fontStyle === 'Poppins' ? 'selected' : ''}>Poppins</option>
                                <option value="Roboto" ${cfg.fontStyle === 'Roboto' ? 'selected' : ''}>Roboto</option>
                                <option value="Be Vietnam Pro" ${cfg.fontStyle === 'Be Vietnam Pro' ? 'selected' : ''}>Be Vietnam Pro</option>
                                <option value="JetBrains Mono" ${cfg.fontStyle === 'JetBrains Mono' ? 'selected' : ''}>JetBrains Mono</option>
                            </select>
                            <div style="display:flex; gap:0.35rem;">
                                <div style="flex:1;">
                                    <label class="field-label">Font Size</label>
                                    <input type="number" class="config-input" value="${escapeAttr(cfg.fontSize)}" oninput="updateNodeConfig('${nodeId}', 'fontSize', this.value)">
                                </div>
                                <div style="width:48px;">
                                    <label class="field-label">Color</label>
                                    <input type="color" class="config-input" value="${escapeAttr(cfg.fontColor)}" oninput="updateNodeConfig('${nodeId}', 'fontColor', this.value); refreshNodeCard('${nodeId}');" style="height:28px; padding:2px;">
                                </div>
                            </div>
                        ` : `
                            <label class="field-label">Logo Image</label>
                            <input type="file" accept="image/*" class="config-input" onchange="handleWatermarkLogoUpload(this)" style="padding:0.28rem;">
                            <label class="field-label">Scale (${escapeAttr(cfg.logoScale)}%)</label>
                            <input type="range" min="5" max="75" value="${escapeAttr(cfg.logoScale)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'logoScale', this.value); renderConfigPanel('${nodeId}');">
                        `}
                        ${gridHtml}
                        <label class="field-label">Opacity (${escapeAttr(cfg.opacity)}%)</label>
                        <input type="range" min="0" max="100" value="${escapeAttr(cfg.opacity)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'opacity', this.value); refreshNodeCard('${nodeId}'); renderConfigPanel('${nodeId}');">
                    `;
                }
            },
            'Caption Overlay': {
                category: 'Social & Marketing',
                icon: 'title',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: {
                    headline: 'STUDIO RELEASE',
                    badge: 'PRO',
                    position: 'bottom',
                    textColor: '#ffffff',
                    pillBgColor: '#EE1C4B',
                    fontSize: '36',
                    muted: false
                },
                renderInline: (nodeId, cfg) => `
                    <input type="color" class="inline-color-dot" value="${escapeAttr(cfg.pillBgColor)}" oninput="updateNodeConfig('${nodeId}', 'pillBgColor', this.value)">
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'position', this.value)">
                        <option value="bottom" ${cfg.position === 'bottom' ? 'selected' : ''}>Bottom</option>
                        <option value="top" ${cfg.position === 'top' ? 'selected' : ''}>Top</option>
                        <option value="center" ${cfg.position === 'center' ? 'selected' : ''}>Center</option>
                    </select>
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Headline Text</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.headline)}" oninput="updateNodeConfig('${nodeId}', 'headline', this.value)">
                    <label class="field-label">Badge / Tag</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.badge)}" oninput="updateNodeConfig('${nodeId}', 'badge', this.value)">
                    <label class="field-label">Position</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'position', this.value); refreshNodeCard('${nodeId}');">
                        <option value="bottom" ${cfg.position === 'bottom' ? 'selected' : ''}>Bottom</option>
                        <option value="top" ${cfg.position === 'top' ? 'selected' : ''}>Top</option>
                        <option value="center" ${cfg.position === 'center' ? 'selected' : ''}>Center</option>
                    </select>
                    <div style="display:flex; gap:0.35rem;">
                        <div style="flex:1;">
                            <label class="field-label">Font Size</label>
                            <input type="number" class="config-input" value="${escapeAttr(cfg.fontSize)}" oninput="updateNodeConfig('${nodeId}', 'fontSize', this.value)">
                        </div>
                        <div style="width:44px;">
                            <label class="field-label">Text</label>
                            <input type="color" class="config-input" value="${escapeAttr(cfg.textColor)}" oninput="updateNodeConfig('${nodeId}', 'textColor', this.value)" style="height:28px; padding:2px;">
                        </div>
                        <div style="width:44px;">
                            <label class="field-label">Pill</label>
                            <input type="color" class="config-input" value="${escapeAttr(cfg.pillBgColor)}" oninput="updateNodeConfig('${nodeId}', 'pillBgColor', this.value); refreshNodeCard('${nodeId}');" style="height:28px; padding:2px;">
                        </div>
                    </div>
                `
            },
            'Border & Shadow': {
                category: 'Overlay & Style',
                icon: 'frame_inspect',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { padding: '32', borderWidth: '4', borderColor: '#EE1C4B', shadowBlur: '24', muted: false },
                renderInline: (nodeId, cfg) => `
                    <input type="color" class="inline-color-dot" value="${escapeAttr(cfg.borderColor)}" oninput="updateNodeConfig('${nodeId}', 'borderColor', this.value)">
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">Pad</span>
                    <input type="number" min="0" class="inline-mini-input" value="${escapeAttr(cfg.padding)}" oninput="updateNodeConfig('${nodeId}', 'padding', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <div style="display:flex; gap:0.35rem;">
                        <div style="flex:1;">
                            <label class="field-label">Padding (px)</label>
                            <input type="number" min="0" class="config-input" value="${escapeAttr(cfg.padding)}" oninput="updateNodeConfig('${nodeId}', 'padding', this.value); refreshNodeCard('${nodeId}');">
                        </div>
                        <div style="flex:1;">
                            <label class="field-label">Border (px)</label>
                            <input type="number" min="0" class="config-input" value="${escapeAttr(cfg.borderWidth)}" oninput="updateNodeConfig('${nodeId}', 'borderWidth', this.value)">
                        </div>
                    </div>
                    <label class="field-label">Border Color</label>
                    <input type="color" class="config-input" value="${escapeAttr(cfg.borderColor)}" oninput="updateNodeConfig('${nodeId}', 'borderColor', this.value); refreshNodeCard('${nodeId}');" style="height:28px; padding:2px;">
                    <label class="field-label">Shadow Blur (px)</label>
                    <input type="number" min="0" max="120" class="config-input" value="${escapeAttr(cfg.shadowBlur)}" oninput="updateNodeConfig('${nodeId}', 'shadowBlur', this.value)">
                `
            },
            'Color Filter': {
                category: 'Overlay & Style',
                icon: 'palette',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { filterMode: 'normal', brightness: '100', contrast: '100', saturation: '100', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'filterMode', this.value)">
                        <option value="normal" ${cfg.filterMode === 'normal' ? 'selected' : ''}>Normal</option>
                        <option value="grayscale" ${cfg.filterMode === 'grayscale' ? 'selected' : ''}>Grayscale</option>
                        <option value="sepia" ${cfg.filterMode === 'sepia' ? 'selected' : ''}>Sepia</option>
                    </select>
                    <input type="number" class="inline-mini-input" value="${escapeAttr(cfg.brightness)}" oninput="updateNodeConfig('${nodeId}', 'brightness', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Color Mode</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'filterMode', this.value); refreshNodeCard('${nodeId}');">
                        <option value="normal" ${cfg.filterMode === 'normal' ? 'selected' : ''}>Normal</option>
                        <option value="grayscale" ${cfg.filterMode === 'grayscale' ? 'selected' : ''}>Grayscale</option>
                        <option value="sepia" ${cfg.filterMode === 'sepia' ? 'selected' : ''}>Sepia</option>
                    </select>
                    <label class="field-label">Brightness (${escapeAttr(cfg.brightness)}%)</label>
                    <input type="range" min="30" max="180" value="${escapeAttr(cfg.brightness)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'brightness', this.value); renderConfigPanel('${nodeId}');">
                    <label class="field-label">Contrast (${escapeAttr(cfg.contrast)}%)</label>
                    <input type="range" min="40" max="180" value="${escapeAttr(cfg.contrast)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'contrast', this.value); renderConfigPanel('${nodeId}');">
                    <label class="field-label">Saturation (${escapeAttr(cfg.saturation)}%)</label>
                    <input type="range" min="0" max="200" value="${escapeAttr(cfg.saturation)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'saturation', this.value); renderConfigPanel('${nodeId}');">
                `
            },
            'Duotone / LUT': {
                category: 'Overlay & Style',
                icon: 'tonality',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { primaryColor: '#121218', secondaryColor: '#EE1C4B', intensity: '80', vignette: '25', muted: false },
                renderInline: (nodeId, cfg) => `
                    <input type="color" class="inline-color-dot" value="${escapeAttr(cfg.primaryColor)}" oninput="updateNodeConfig('${nodeId}', 'primaryColor', this.value)">
                    <input type="color" class="inline-color-dot" value="${escapeAttr(cfg.secondaryColor)}" oninput="updateNodeConfig('${nodeId}', 'secondaryColor', this.value)">
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">Vig</span>
                    <input type="number" min="0" max="100" class="inline-mini-input" value="${escapeAttr(cfg.vignette)}" oninput="updateNodeConfig('${nodeId}', 'vignette', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <div style="display:flex; gap:0.38rem;">
                        <div style="flex:1;">
                            <label class="field-label">Primary</label>
                            <input type="color" class="config-input" value="${escapeAttr(cfg.primaryColor)}" oninput="updateNodeConfig('${nodeId}', 'primaryColor', this.value); refreshNodeCard('${nodeId}');" style="height:28px; padding:2px;">
                        </div>
                        <div style="flex:1;">
                            <label class="field-label">Secondary</label>
                            <input type="color" class="config-input" value="${escapeAttr(cfg.secondaryColor)}" oninput="updateNodeConfig('${nodeId}', 'secondaryColor', this.value); refreshNodeCard('${nodeId}');" style="height:28px; padding:2px;">
                        </div>
                    </div>
                    <label class="field-label">Intensity (${escapeAttr(cfg.intensity)}%)</label>
                    <input type="range" min="0" max="100" value="${escapeAttr(cfg.intensity)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'intensity', this.value); renderConfigPanel('${nodeId}');">
                    <label class="field-label">Vignette (${escapeAttr(cfg.vignette)}%)</label>
                    <input type="range" min="0" max="100" value="${escapeAttr(cfg.vignette)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'vignette', this.value); refreshNodeCard('${nodeId}'); renderConfigPanel('${nodeId}');">
                `
            },
            'Branch Filter': {
                category: 'Logic & Batch',
                icon: 'call_split',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [
                    { id: 'true', label: 'Match', type: 'filter' },
                    { id: 'false', label: 'Else', type: 'filter' },
                    { id: 'landscape', label: 'Landscape', type: 'filter' },
                    { id: 'portrait', label: 'Portrait', type: 'filter' },
                    { id: 'square', label: 'Square', type: 'filter' }
                ],
                defaultConfig: { filterCriteria: 'all', minWidth: '0', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'filterCriteria', this.value)">
                        <option value="all" ${cfg.filterCriteria === 'all' ? 'selected' : ''}>All</option>
                        <option value="landscape" ${cfg.filterCriteria === 'landscape' ? 'selected' : ''}>Landscape</option>
                        <option value="portrait" ${cfg.filterCriteria === 'portrait' ? 'selected' : ''}>Portrait</option>
                        <option value="square" ${cfg.filterCriteria === 'square' ? 'selected' : ''}>Square</option>
                    </select>
                    <input type="number" min="0" class="inline-mini-input" value="${escapeAttr(cfg.minWidth)}" oninput="updateNodeConfig('${nodeId}', 'minWidth', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Orientation / Filter</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'filterCriteria', this.value); refreshNodeCard('${nodeId}');">
                        <option value="all" ${cfg.filterCriteria === 'all' ? 'selected' : ''}>All (Min Width)</option>
                        <option value="landscape" ${cfg.filterCriteria === 'landscape' ? 'selected' : ''}>Landscape</option>
                        <option value="portrait" ${cfg.filterCriteria === 'portrait' ? 'selected' : ''}>Portrait</option>
                        <option value="square" ${cfg.filterCriteria === 'square' ? 'selected' : ''}>Square</option>
                    </select>
                    <label class="field-label">Min Width (px)</label>
                    <input type="number" min="0" class="config-input" value="${escapeAttr(cfg.minWidth)}" oninput="updateNodeConfig('${nodeId}', 'minWidth', this.value); refreshNodeCard('${nodeId}');">
                `
            },
            'Smart Batch Rename': {
                category: 'Logic & Batch',
                icon: 'drive_file_rename_outline',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Renamed', type: 'image' }],
                defaultConfig: { template: '{name}_{index:001}_{date}_{w}x{h}', muted: false },
                renderInline: (nodeId, cfg) => `
                    <input type="text" class="inline-mini-input" style="width:100%;" value="${escapeAttr(cfg.template)}" oninput="updateNodeConfig('${nodeId}', 'template', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Pattern Template</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.template)}" oninput="updateNodeConfig('${nodeId}', 'template', this.value); refreshNodeCard('${nodeId}');">
                    <div style="font-size:0.62rem; color:var(--text-deep-muted); line-height:1.45;">
                        Tokens: <code class="mono">{name}</code>, <code class="mono">{index:001}</code>, <code class="mono">{date}</code>, <code class="mono">{w}x{h}</code>
                    </div>
                `
            },
            'File Rename': {
                category: 'Logic & Batch',
                icon: 'edit',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Renamed', type: 'image' }],
                defaultConfig: { prefix: 'hp_', suffix: '_out', muted: false },
                renderInline: (nodeId, cfg) => `
                    <input type="text" class="inline-mini-input" value="${escapeAttr(cfg.prefix)}" placeholder="pre_" oninput="updateNodeConfig('${nodeId}', 'prefix', this.value)">
                    <input type="text" class="inline-mini-input" value="${escapeAttr(cfg.suffix)}" placeholder="_suf" oninput="updateNodeConfig('${nodeId}', 'suffix', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Prefix</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.prefix)}" oninput="updateNodeConfig('${nodeId}', 'prefix', this.value); refreshNodeCard('${nodeId}');">
                    <label class="field-label">Suffix</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.suffix)}" oninput="updateNodeConfig('${nodeId}', 'suffix', this.value); refreshNodeCard('${nodeId}');">
                `
            },
            'Compression Optimizer': {
                category: 'Logic & Batch',
                icon: 'compress',
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Image', type: 'image' }],
                defaultConfig: { format: 'image/jpeg', quality: '82', stripAlpha: false, bgColor: '#ffffff', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'format', this.value)">
                        <option value="image/jpeg" ${cfg.format === 'image/jpeg' ? 'selected' : ''}>JPG</option>
                        <option value="image/webp" ${cfg.format === 'image/webp' ? 'selected' : ''}>WebP</option>
                        <option value="image/png" ${cfg.format === 'image/png' ? 'selected' : ''}>PNG</option>
                    </select>
                    <span class="mono" style="font-size:0.61rem; color:var(--text-deep-muted);">Q</span>
                    <input type="number" min="10" max="100" class="inline-mini-input" value="${escapeAttr(cfg.quality)}" oninput="updateNodeConfig('${nodeId}', 'quality', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Format</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'format', this.value); refreshNodeCard('${nodeId}');">
                        <option value="image/jpeg" ${cfg.format === 'image/jpeg' ? 'selected' : ''}>JPEG</option>
                        <option value="image/webp" ${cfg.format === 'image/webp' ? 'selected' : ''}>WebP</option>
                        <option value="image/png" ${cfg.format === 'image/png' ? 'selected' : ''}>PNG</option>
                    </select>
                    <label class="field-label">Quality (${escapeAttr(cfg.quality)}%)</label>
                    <input type="range" min="10" max="100" value="${escapeAttr(cfg.quality)}" style="width:100%; accent-color:var(--accent);" oninput="updateNodeConfig('${nodeId}', 'quality', this.value); refreshNodeCard('${nodeId}'); renderConfigPanel('${nodeId}');">
                    <label class="inline-check">
                        <input type="checkbox" ${cfg.stripAlpha ? 'checked' : ''} onchange="updateNodeConfig('${nodeId}', 'stripAlpha', this.checked)">
                        <span>Strip Alpha (Solid Fill)</span>
                    </label>
                    <label class="field-label">Fill Color</label>
                    <input type="color" class="config-input" value="${escapeAttr(cfg.bgColor)}" oninput="updateNodeConfig('${nodeId}', 'bgColor', this.value)" style="height:28px; padding:2px;">
                `
            },
            'Contact Sheet': {
                category: 'Social & Marketing',
                icon: 'grid_on',
                inputs: [{ id: 'in', label: 'Images', type: 'image' }],
                outputs: [{ id: 'out', label: 'Sheet', type: 'image' }],
                defaultConfig: { cols: '2', gap: '16', bgColor: '#050505', muted: false },
                renderInline: (nodeId, cfg) => `
                    <select class="inline-mini-select" onchange="updateNodeConfig('${nodeId}', 'cols', this.value)">
                        <option value="2" ${String(cfg.cols) === '2' ? 'selected' : ''}>2 Cols</option>
                        <option value="3" ${String(cfg.cols) === '3' ? 'selected' : ''}>3 Cols</option>
                        <option value="4" ${String(cfg.cols) === '4' ? 'selected' : ''}>4 Cols</option>
                    </select>
                    <input type="color" class="inline-color-dot" value="${escapeAttr(cfg.bgColor)}" oninput="updateNodeConfig('${nodeId}', 'bgColor', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">Grid Columns</label>
                    <select class="config-input" onchange="updateNodeConfig('${nodeId}', 'cols', this.value); refreshNodeCard('${nodeId}');">
                        <option value="2" ${String(cfg.cols) === '2' ? 'selected' : ''}>2 Columns</option>
                        <option value="3" ${String(cfg.cols) === '3' ? 'selected' : ''}>3 Columns</option>
                        <option value="4" ${String(cfg.cols) === '4' ? 'selected' : ''}>4 Columns</option>
                    </select>
                    <label class="field-label">Tile Gap (px)</label>
                    <input type="number" min="0" max="80" class="config-input" value="${escapeAttr(cfg.gap)}" oninput="updateNodeConfig('${nodeId}', 'gap', this.value)">
                    <label class="field-label">Background Color</label>
                    <input type="color" class="config-input" value="${escapeAttr(cfg.bgColor)}" oninput="updateNodeConfig('${nodeId}', 'bgColor', this.value); refreshNodeCard('${nodeId}');" style="height:28px; padding:2px;">
                `
            },
            'ZIP Archive': {
                category: 'Export',
                icon: 'archive',
                inputs: [{ id: 'in', label: 'Stream', type: 'image' }],
                outputs: [{ id: 'out', label: 'Bundle', type: 'archive' }],
                defaultConfig: { fileName: 'heinpop_bundle.zip', subfolder: 'exports', includeManifest: true, muted: false },
                renderInline: (nodeId, cfg) => `
                    <input type="text" class="inline-mini-input" style="width:100%;" value="${escapeAttr(cfg.fileName)}" oninput="updateNodeConfig('${nodeId}', 'fileName', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <label class="field-label">ZIP Filename</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.fileName)}" oninput="updateNodeConfig('${nodeId}', 'fileName', this.value); refreshNodeCard('${nodeId}');">
                    <label class="field-label">Subfolder Name (Optional)</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.subfolder)}" placeholder="e.g. deliverables" oninput="updateNodeConfig('${nodeId}', 'subfolder', this.value)">
                    <label class="inline-check">
                        <input type="checkbox" ${cfg.includeManifest !== false ? 'checked' : ''} onchange="updateNodeConfig('${nodeId}', 'includeManifest', this.checked)">
                        <span>Include Handover Manifest (JSON + TXT)</span>
                    </label>
                `
            }
        };

        function toggleMultiExportPlatform(nodeId, platformKey, checked) {
            if (!nodesData[nodeId]) return;
            const cur = Array.isArray(nodesData[nodeId].config.platforms) ? [...nodesData[nodeId].config.platforms] : [];
            const next = checked
                ? Array.from(new Set([...cur, platformKey]))
                : cur.filter((k) => k !== platformKey);
            nodesData[nodeId].config.platforms = next.length ? next : ['ig_square'];
            refreshNodeCard(nodeId);
            scheduleLivePreview();
        }

        function isNodeMuted(nodeId) {
            return Boolean(nodesData[nodeId]?.config?.muted);
        }

let selectedNodeIds = new Set();

        function selectNode(nodeId, event) {
            if (event) event.stopPropagation();
            if (!nodeId || !nodesData[nodeId]) return;
            selectedWireId = null;
            selectedFrameId = null;
            renderGroupFramesDOM();

            if (event?.shiftKey) {
                if (selectedNodeIds.has(nodeId) && selectedNodeIds.size > 1) {
                    selectedNodeIds.delete(nodeId);
                } else {
                    selectedNodeIds.add(nodeId);
                }
            } else {
                selectedNodeIds = new Set([nodeId]);
            }

            document.querySelectorAll('.node-card').forEach((el) => {
                el.classList.toggle('selected', selectedNodeIds.has(el.id));
            });

            selectedNodeId = selectedNodeIds.has(nodeId) ? nodeId : Array.from(selectedNodeIds)[0] || null;
            if (selectedNodeId) renderConfigPanel(selectedNodeId);
            redrawLines();
            drawMinimap();
        }

        function deselectAllNodes() {
            selectedNodeIds.clear();
            document.querySelectorAll('.node-card').forEach((el) => el.classList.remove('selected'));
            selectedNodeId = null;
            const panel = document.getElementById('config-panel-content');
            if (panel) panel.innerHTML = 'Select a node to inspect parameters.';
            drawMinimap();
        }

        /* =====================================================================
           4. ACCOUNT PROFILE, FIRESTORE SYNC, CUSTOM GROUPS & AI STUDIO
           ===================================================================== */
        const ACCOUNT_STORAGE_KEY = 'heinpop_studio_account_v3';
        const CUSTOM_GROUPS_STORAGE_KEY = 'heinpop_studio_custom_groups_v3';
        const SHORTCUT_BADGES_STORAGE_KEY = 'heinpop_studio_shortcut_badges_v3';
        const AI_SESSION_STORAGE_KEY = 'heinpop_studio_ai_session_v3';
        const CUSTOM_PRESETS_STORAGE_KEY = 'heinpop_studio_custom_presets_v3';

        let studioAccountState = {
            signedIn: false,
            displayName: 'Creator Studio',
            handle: '@heinpop_creator',
            cloudSyncStatus: 'Local Ready'
        };

        let customNodeGroups = [];
        let customUserPresets = [];

        let aiSessionState = {
            history: [
                {
                    role: 'assistant',
                    text: 'Welcome to HeinPop AI Studio! Ask HeinPop AI or describe an image campaign, watermark style, or batch naming workflow.'
                }
            ]
        };

        function loadAccountAndGroupsFromStorage() {
            try {
                const accRaw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
                if (accRaw) studioAccountState = { ...studioAccountState, ...JSON.parse(accRaw) };
            } catch (_e) { /* ignore */ }

            try {
                const grpRaw = localStorage.getItem(CUSTOM_GROUPS_STORAGE_KEY);
                const parsed = grpRaw ? JSON.parse(grpRaw) : [];
                customNodeGroups = Array.isArray(parsed) ? parsed : [];
                customNodeGroups.forEach(registerCustomGroupInRegistry);
            } catch (_e) {
                customNodeGroups = [];
            }

            try {
                const aiRaw = localStorage.getItem(AI_SESSION_STORAGE_KEY);
                if (aiRaw) {
                    const parsedAi = JSON.parse(aiRaw);
                    if (Array.isArray(parsedAi.history) && parsedAi.history.length) {
                        aiSessionState.history = parsedAi.history;
                    }
                }
            } catch (_e) { /* ignore */ }

            try {
                const showBadges = localStorage.getItem(SHORTCUT_BADGES_STORAGE_KEY) === 'true';
                if (showBadges) {
                    document.body.classList.add('show-shortcut-badges');
                    document.getElementById('btn-shortcut-badges')?.classList.add('active');
                }
            } catch (_e) { /* ignore */ }
        }

        function loadCustomPresetsFromStorage() {
            try {
                const raw = localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
                const parsed = raw ? JSON.parse(raw) : [];
                customUserPresets = Array.isArray(parsed) ? parsed : [];
            } catch (_e) {
                customUserPresets = [];
            }
        }

        async function persistAllStudioDataToCloudAndLocal() {
            try {
                localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(studioAccountState));
                localStorage.setItem(CUSTOM_GROUPS_STORAGE_KEY, JSON.stringify(customNodeGroups));
                localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(customUserPresets));
                localStorage.setItem(AI_SESSION_STORAGE_KEY, JSON.stringify(aiSessionState));
            } catch (_e) { /* ignore */ }

            if (window.HeinPopFirebaseBridge?.getCurrentUser()) {
                const ok = await window.HeinPopFirebaseBridge.syncStudioBundle(customNodeGroups, customUserPresets);
                if (ok) {
                    studioAccountState.cloudSyncStatus = 'Firestore Synced';
                    const ind = document.getElementById('ai-sync-indicator');
                    if (ind) ind.textContent = 'FIRESTORE SYNCED';
                }
            }
        }

        window.onStudioAuthChanged = async function (user, remoteBundle) {
            if (user) {
                studioAccountState.signedIn = true;
                studioAccountState.displayName = user.displayName || studioAccountState.displayName;
                studioAccountState.handle = user.email ? `@${user.email.split('@')[0]}` : studioAccountState.handle;
                studioAccountState.cloudSyncStatus = 'Firestore Synced';

                if (remoteBundle) {
                    if (Array.isArray(remoteBundle.customNodeGroups)) {
                        const existingIds = new Set(customNodeGroups.map((g) => g.id));
                        remoteBundle.customNodeGroups.forEach((g) => {
                            if (g && g.id && g.name && !existingIds.has(g.id)) {
                                customNodeGroups.push(g);
                                registerCustomGroupInRegistry(g);
                            }
                        });
                    }
                    if (Array.isArray(remoteBundle.customUserPresets)) {
                        const existingPIds = new Set(customUserPresets.map((p) => p.id));
                        remoteBundle.customUserPresets.forEach((p) => {
                            if (p && p.id && p.name && !existingPIds.has(p.id)) {
                                customUserPresets.push(p);
                            }
                        });
                    }
                }

                const bridgeHist = window.HeinPopFirebaseBridge?.getHistory?.();
                if (Array.isArray(bridgeHist) && bridgeHist.length) {
                    aiSessionState.history = bridgeHist.map((m) => ({
                        role: m.role === 'user' ? 'user' : 'assistant',
                        text: m.content || ''
                    }));
                }
            } else {
                studioAccountState.signedIn = false;
                studioAccountState.cloudSyncStatus = 'Local Ready';
            }

            await persistAllStudioDataToCloudAndLocal();
            renderPresetSelector();
            renderSidebarAndToolbox();
            renderAIModalChatFeed();
        };

        function toggleShortcutBadges() {
            const active = document.body.classList.toggle('show-shortcut-badges');
            document.getElementById('btn-shortcut-badges')?.classList.toggle('active', active);
            try {
                localStorage.setItem(SHORTCUT_BADGES_STORAGE_KEY, String(active));
            } catch (_e) { /* ignore */ }
            logMessage(`> [UI] Shortcut hint badges ${active ? 'enabled' : 'hidden'}.`);
        }

        async function syncAccountProfile() {
            const nameInput = document.getElementById('account-name-input');
            const handleInput = document.getElementById('account-handle-input');
            if (nameInput && nameInput.value.trim()) studioAccountState.displayName = nameInput.value.trim();
            if (handleInput && handleInput.value.trim()) studioAccountState.handle = handleInput.value.trim();
            await persistAllStudioDataToCloudAndLocal();
            renderSidebarAndToolbox();
            logMessage(`> [ACCOUNT] Saved profile for ${studioAccountState.displayName}.`);
        }

        function registerCustomGroupInRegistry(groupDef) {
            if (!groupDef || !groupDef.id || !groupDef.name) return;
            const regKey = `Group: ${groupDef.name}`;
            const firstStep = Array.isArray(groupDef.steps) && groupDef.steps[0] ? groupDef.steps[0] : {};

            nodeRegistry[regKey] = {
                category: 'Custom Groups',
                icon: 'account_tree',
                isCustomGroup: true,
                customGroupId: groupDef.id,
                inputs: [{ id: 'in', label: 'Image', type: 'image' }],
                outputs: [{ id: 'out', label: 'Output', type: 'image' }],
                defaultConfig: {
                    groupLabel: groupDef.name,
                    watermarkText: firstStep.watermarkText ?? 'HEINPOP',
                    captionText: firstStep.captionText ?? '',
                    resizeWidth: firstStep.resizeWidth ?? '1080',
                    resizeHeight: firstStep.resizeHeight ?? '1080',
                    muted: false
                },
                renderInline: (nodeId, cfg) => `
                    <span class="mono" style="font-size:0.6rem; color:var(--accent);">${(groupDef.steps || []).length} steps</span>
                    <input type="text" class="inline-mini-input" style="width:90px;" value="${escapeAttr(cfg.watermarkText)}" oninput="updateNodeConfig('${nodeId}', 'watermarkText', this.value)">
                `,
                renderUI: (nodeId, cfg) => `
                    <div style="font-size:0.62rem; color:var(--text-deep-muted); margin-bottom:0.35rem;">
                        ${escapeHtml(groupDef.description || 'Reusable multi-step custom node group')}
                    </div>
                    <label class="field-label">Exposed Watermark Label</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.watermarkText)}" oninput="updateNodeConfig('${nodeId}', 'watermarkText', this.value)">
                    <label class="field-label">Exposed Caption Pill</label>
                    <input type="text" class="config-input" value="${escapeAttr(cfg.captionText)}" oninput="updateNodeConfig('${nodeId}', 'captionText', this.value)">
                    <div style="display:flex; gap:0.35rem;">
                        <div style="flex:1;">
                            <label class="field-label">Target W</label>
                            <input type="number" class="config-input" value="${escapeAttr(cfg.resizeWidth)}" oninput="updateNodeConfig('${nodeId}', 'resizeWidth', this.value)">
                        </div>
                        <div style="flex:1;">
                            <label class="field-label">Target H</label>
                            <input type="number" class="config-input" value="${escapeAttr(cfg.resizeHeight)}" oninput="updateNodeConfig('${nodeId}', 'resizeHeight', this.value)">
                        </div>
                    </div>
                `
            };
        }

        async function buildCustomNodeGroupFromGraph(customName = '', customDesc = '', customSteps = null) {
            const nameInput = document.getElementById('custom-group-name-input');
            const name = String(customName || nameInput?.value || '').trim() || `Brand Kit #${customNodeGroups.length + 1}`;
            const desc = String(customDesc || '').trim() || `Created by ${studioAccountState.handle}`;

            const steps = Array.isArray(customSteps) && customSteps.length
                ? customSteps
                : Object.values(nodesData)
                    .filter((n) => n.type !== 'Asset Upload' && n.type !== 'ZIP Archive')
                    .map((n) => ({ type: n.type, config: { ...n.config } }));

            const finalSteps = steps.length
                ? steps
                : [
                    { type: 'Smart Canvas', config: { ...nodeRegistry['Smart Canvas'].defaultConfig } },
                    { type: 'Watermark', config: { ...nodeRegistry['Watermark'].defaultConfig } }
                ];

            const groupObj = {
                id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name,
                description: desc,
                owner: studioAccountState.handle,
                steps: finalSteps
            };

            customNodeGroups.unshift(groupObj);
            registerCustomGroupInRegistry(groupObj);
            if (nameInput) nameInput.value = '';
            await persistAllStudioDataToCloudAndLocal();
            renderSidebarAndToolbox();
            logMessage(`> [GROUP] Created Custom Node Group "${name}" (${finalSteps.length} steps).`);
        }

        async function deleteCustomNodeGroup(groupId) {
            const idx = customNodeGroups.findIndex((g) => g.id === groupId);
            if (idx === -1) return;
            const grp = customNodeGroups[idx];
            delete nodeRegistry[`Group: ${grp.name}`];
            customNodeGroups.splice(idx, 1);
            await persistAllStudioDataToCloudAndLocal();
            renderSidebarAndToolbox();
            logMessage(`> [GROUP] Deleted Custom Node Group "${grp.name}".`);
        }

        async function execCustomNodeGroup(file, node, index = 0) {
            const groupDef = customNodeGroups.find((g) => `Group: ${g.name}` === node.type || g.id === nodeRegistry[node.type]?.customGroupId);
            if (!groupDef || !Array.isArray(groupDef.steps) || !groupDef.steps.length) return file;

            let curFiles = [file];
            const exposedCfg = node.config || {};

            for (const step of groupDef.steps) {
                const stepCfg = { ...(step.config || {}), muted: false };
                if (step.type === 'Watermark' && exposedCfg.watermarkText !== undefined) {
                    stepCfg.text = exposedCfg.watermarkText;
                }
                if (step.type === 'Caption Overlay' && exposedCfg.captionText !== undefined) {
                    stepCfg.headline = exposedCfg.captionText;
                }
                if (step.type === 'Image Resize') {
                    if (exposedCfg.resizeWidth) stepCfg.width = exposedCfg.resizeWidth;
                    if (exposedCfg.resizeHeight) stepCfg.height = exposedCfg.resizeHeight;
                }
                curFiles = await transformFilesByNode({ type: step.type, config: stepCfg }, curFiles, 'true', index);
            }
            return curFiles[0] || file;
        }

        /* =====================================================================
           4B. HEINPOP AI STUDIO ASSISTANT (VERCEL PROXY + GRAPH BUILDER)
           ===================================================================== */
        function applyAIStarterChip(text) {
            const inp = document.getElementById('ai-prompt-input');
            if (inp) {
                inp.value = text;
                inp.focus();
            }
        }

        function setModalAIPrompt(text) {
            const inp = document.getElementById('ai-modal-prompt-input');
            if (inp) {
                inp.value = text;
                inp.focus();
            }
        }

        function openAIStudioModal() {
            closeQuickNodeMenu();
            closeStudioModal();
            closeLoginModal();
            const backdrop = document.getElementById('ai-studio-modal-backdrop');
            if (!backdrop) return;
            const drawerPrompt = document.getElementById('ai-prompt-input')?.value || '';
            const modalInput = document.getElementById('ai-modal-prompt-input');
            if (modalInput && drawerPrompt && !modalInput.value) modalInput.value = drawerPrompt;
            renderAIModalChatFeed();
            backdrop.classList.add('open');
            setTimeout(() => modalInput?.focus(), 20);
        }

        function closeAIStudioModal() {
            document.getElementById('ai-studio-modal-backdrop')?.classList.remove('open');
        }

        function clearAIChatHistory() {
            window.HeinPopFirebaseBridge?.clearHistory?.();
            aiSessionState.history = [
                { role: 'assistant', text: 'Chat history cleared. Enter a prompt below to query HeinPop AI or build an image workflow.' }
            ];
            persistAllStudioDataToCloudAndLocal();
            renderAIModalChatFeed();
        }

        function renderAIModalChatFeed() {
            const feed = document.getElementById('ai-modal-chat-feed');
            if (!feed) return;
            feed.innerHTML = aiSessionState.history.map((m) => `
                <div class="ai-chat-bubble ${m.role === 'user' ? 'user' : 'assistant'}">${escapeHtml(m.text)}</div>
            `).join('');
            feed.scrollTop = feed.scrollHeight;
        }

        function setAIAssistantOutput(text) {
            const box = document.getElementById('ai-assistant-output');
            if (box) box.textContent = text;
        }

        function recordAIChatExchange(userPrompt, assistantReply) {
            aiSessionState.history.push({ role: 'user', text: userPrompt });
            aiSessionState.history.push({ role: 'assistant', text: assistantReply });
            if (aiSessionState.history.length > 24) {
                aiSessionState.history = aiSessionState.history.slice(-24);
            }
            setAIAssistantOutput(assistantReply);
            renderAIModalChatFeed();
            persistAllStudioDataToCloudAndLocal();
        }

        function applyPipelineBlueprint(stepsList, titleLabel = 'AI Workflow') {
            pushHistorySnapshot();
            const nextNodes = {};
            const nextPos = {};
            const nextConns = [];

            const fullChain = [
                { type: 'Asset Upload', config: { assetFolder: 'ai_campaign', muted: false } },
                ...stepsList,
                { type: 'ZIP Archive', config: { fileName: 'heinpop_ai_delivery.zip', subfolder: 'campaign', includeManifest: true, muted: false } }
            ];

            fullChain.forEach((st, idx) => {
                if (!nodeRegistry[st.type]) return;
                const id = `ai-n-${idx + 1}-${Date.now().toString(36).slice(-3)}`;
                nextNodes[id] = {
                    type: st.type,
                    config: { ...nodeRegistry[st.type].defaultConfig, ...(st.config || {}) }
                };
                nextPos[id] = { left: 32 + idx * 270, top: 88 };
                if (idx > 0) {
                    const prevId = Object.keys(nextNodes)[idx - 1];
                    nextConns.push({
                        id: `ai-w-${idx}`,
                        from: prevId,
                        fromPort: 'out',
                        to: id,
                        toPort: 'in'
                    });
                }
            });

            nodesData = nextNodes;
            nodePositions = nextPos;
            connections = nextConns;
            nodeStatusMap = {};
            pinnedPreviewNodeId = null;
            updatePinPreviewUI();
            renderInitialNodesOnCanvas();
            fitCanvasToView();
            scheduleLivePreview();
            logMessage(`> [AI] Generated "${titleLabel}" with ${fullChain.length} nodes.`);
        }

        function buildStepsFromPromptText(promptText) {
            const ql = String(promptText || '').toLowerCase();
            const steps = [];

            if (ql.includes('contact') || ql.includes('sheet') || ql.includes('grid')) {
                steps.push({ type: 'Border & Shadow', config: { padding: '24', borderWidth: '3', borderColor: '#EE1C4B', shadowBlur: '18' } });
                steps.push({ type: 'Contact Sheet', config: { cols: '2', gap: '18', bgColor: '#050505' } });
            } else if (ql.includes('multi') || ql.includes('platform') || ql.includes('pack') || ql.includes('campaign')) {
                steps.push({ type: 'Platform Multi-Export', config: { platforms: ['ig_square', 'ig_feed', 'story_vertical', 'yt_thumb'], fitMode: 'blur-bg', format: 'image/jpeg', quality: '88' } });
            } else if (ql.includes('story') || ql.includes('9:16') || ql.includes('vertical')) {
                steps.push({ type: 'Smart Canvas', config: { preset: 'story_mobile', fitMode: 'blur-bg' } });
            } else if (ql.includes('resize') || ql.includes('webp') || ql.includes('compress')) {
                steps.push({ type: 'Image Resize', config: { width: '1200', height: '1200', fileType: 'image/webp', quality: '84' } });
            } else {
                steps.push({ type: 'Auto Aspect Fit', config: { targetMode: 'auto', fitMode: 'blur-bg', padColor: '#0a0a0a' } });
            }

            if (ql.includes('round') || ql.includes('corner')) {
                steps.push({ type: 'Round Corner', config: { radius: '36', unit: 'px' } });
            }
            if (ql.includes('caption') || ql.includes('promo') || ql.includes('sale') || ql.includes('badge')) {
                steps.push({ type: 'Caption Overlay', config: { headline: 'LIMITED EDITION', badge: 'NEW', position: 'bottom', textColor: '#ffffff', pillBgColor: '#EE1C4B', fontSize: '38' } });
            }
            if (ql.includes('watermark') || ql.includes('logo') || ql.includes('brand') || ql.includes('proof')) {
                steps.push({ type: 'Watermark', config: { wmType: 'text', text: ql.includes('proof') ? 'CLIENT PROOF' : 'HEINPOP STUDIO', fontStyle: 'Poppins', fontSize: '30', fontColor: '#ffffff', logoScale: '22', position: 'bottom-right', padding: '32', opacity: '85' } });
            }
            if (ql.includes('lut') || ql.includes('duotone') || ql.includes('grade') || ql.includes('neon')) {
                steps.push({ type: 'Duotone / LUT', config: { primaryColor: '#121218', secondaryColor: '#EE1C4B', intensity: '78', vignette: '24' } });
            }
            if (ql.includes('webp') || ql.includes('compress') || ql.includes('speed')) {
                steps.push({ type: 'Compression Optimizer', config: { format: 'image/webp', quality: '82', stripAlpha: false, bgColor: '#0a0a0a' } });
            }
            steps.push({ type: 'Smart Batch Rename', config: { template: '{name}_{index:001}_{date}_{w}x{h}' } });
            return steps;
        }

        function runAIGenerateWorkflow(overridePrompt = null) {
            const promptEl = document.getElementById('ai-prompt-input');
            const q = String(overridePrompt ?? promptEl?.value ?? '').trim() || 'Social Campaign Pack';
            if (promptEl && !overridePrompt) promptEl.value = q;

            const steps = buildStepsFromPromptText(q);
            applyPipelineBlueprint(steps, q);

            const reply = `Built ${steps.length + 2}-node image workflow for "${q}":\nAsset Upload → ${steps.map((s) => s.type).join(' → ')} → ZIP Archive.`;
            recordAIChatExchange(q, reply);
        }

        async function sendHeinPopAIChatFromDrawer(overridePrompt = null) {
            const promptEl = document.getElementById('ai-prompt-input');
            const q = String(overridePrompt ?? promptEl?.value ?? '').trim();
            if (!q) {
                setAIAssistantOutput('Please enter a prompt before calling HeinPop AI.');
                return;
            }
            setAIAssistantOutput('Querying HeinPop AI backend...');
            logMessage(`> [AI] Sending prompt to HeinPop AI: "${q}"`);

            const res = await window.HeinPopFirebaseBridge?.queryVercelAI?.(q, {
                isExportRequest: false,
                isCVRequest: false
            });

            const steps = buildStepsFromPromptText(q);
            applyPipelineBlueprint(steps, q);

            const combinedReply = res?.reply
                ? `${res.reply}\n\nPipeline updated: ${steps.map((s) => s.type).join(' → ')}`
                : `Updated pipeline for "${q}": ${steps.map((s) => s.type).join(' → ')}.`;

            recordAIChatExchange(q, combinedReply);
        }

        function runAISuggestCaptionsAndNames(overridePrompt = null) {
            const promptEl = document.getElementById('ai-prompt-input');
            const q = String(overridePrompt ?? promptEl?.value ?? '').trim() || 'Studio Release';
            const slug = q.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'heinpop_drop';
            const today = new Date().toISOString().slice(0, 10);

            const outputText = [
                `Captions for "${q}":`,
                `• Feed (1:1 / 4:5): ${q} — crafted for crisp delivery across every screen. #HeinPopStudio`,
                `• Vertical (9:16): Behind the frame — ${q} formatted with safe-zone framing.`,
                ``,
                `Batch Filename Patterns:`,
                `• Campaign Token: ${slug}_{index:001}_${today}_{w}x{h}`,
                `• Client Proof: ${slug}_proof_{index:001}`
            ].join('\n');

            recordAIChatExchange(`Captions & naming for: ${q}`, outputText);
            logMessage('> [AI] Generated social captions and batch filename patterns.');
        }

        async function runAICreateCustomGroup(overridePrompt = null) {
            const promptEl = document.getElementById('ai-prompt-input');
            const q = String(overridePrompt ?? promptEl?.value ?? '').trim() || 'Brand Proof Kit';
            const groupName = q.length > 26 ? `${q.slice(0, 26)}...` : q;

            await buildCustomNodeGroupFromGraph(groupName, `AI Group: ${q}`, [
                { type: 'Auto Aspect Fit', config: { targetMode: 'auto', fitMode: 'blur-bg', padColor: '#0a0a0a' } },
                { type: 'Caption Overlay', config: { headline: q.toUpperCase(), badge: 'AI', position: 'bottom', textColor: '#ffffff', pillBgColor: '#EE1C4B', fontSize: '34' } },
                { type: 'Watermark', config: { wmType: 'text', text: 'HEINPOP', fontStyle: 'Poppins', fontSize: '28', fontColor: '#ffffff', logoScale: '20', position: 'bottom-right', padding: '28', opacity: '85' } }
            ]);

            const reply = `Created Custom Node Group "Group: ${groupName}" and synced to your toolbox.`;
            recordAIChatExchange(`Create custom group: ${q}`, reply);
        }

        function runModalAIAction(kind) {
            const modalInput = document.getElementById('ai-modal-prompt-input');
            const q = (modalInput?.value || '').trim();
            if (modalInput) {
                const drawerInput = document.getElementById('ai-prompt-input');
                if (drawerInput && q) drawerInput.value = q;
            }
            if (kind === 'captions') runAISuggestCaptionsAndNames(q || 'Studio Release');
            else if (kind === 'group') runAICreateCustomGroup(q || 'Brand Proof Kit');
            else if (kind === 'ai_chat') sendHeinPopAIChatFromDrawer(q || 'Social Campaign Pack');
            else runAIGenerateWorkflow(q || 'Social Campaign Pack');
        }

        /* =====================================================================
           5. ONE-CLICK IMAGE RECIPES, WORKSPACE PRESETS & TOGGLE PANEL STATE
           ===================================================================== */
        const ONE_CLICK_RECIPES = [
            {
                id: 'recipe_promo_social',
                title: 'Promo Social Pack',
                sub: 'Auto fit + caption + multi-size',
                hint: 'Applies Auto Aspect Fit, Caption Overlay, and 4-platform export sizes.',
                steps: [
                    { type: 'Auto Aspect Fit', config: { targetMode: 'auto', fitMode: 'blur-bg', padColor: '#0a0a0a' } },
                    { type: 'Caption Overlay', config: { headline: 'SPECIAL DROP', badge: 'PROMO', position: 'bottom', textColor: '#ffffff', pillBgColor: '#EE1C4B', fontSize: '38' } },
                    { type: 'Platform Multi-Export', config: { platforms: ['ig_square', 'ig_feed', 'story_vertical', 'yt_thumb'], fitMode: 'blur-bg', format: 'image/jpeg', quality: '88' } }
                ]
            },
            {
                id: 'recipe_vertical_story',
                title: 'Vertical 9:16 + Safe Check',
                sub: '1080×1920 blur fill + watermark',
                hint: 'Sets up 9:16 vertical framing, watermark stamp, batch rename, and 9:16 safe-zone guide.',
                steps: [
                    { type: 'Smart Canvas', config: { preset: 'story_mobile', fitMode: 'blur-bg' } },
                    { type: 'Watermark', config: { wmType: 'text', text: '@HEINPOP', fontStyle: 'Poppins', fontSize: '30', fontColor: '#ffffff', logoScale: '20', position: 'bottom-right', padding: '36', opacity: '85' } },
                    { type: 'Smart Batch Rename', config: { template: 'vertical_{index:001}_{date}_{w}x{h}' } }
                ],
                safeZone: 'story_9_16'
            },
            {
                id: 'recipe_client_proof',
                title: 'Client Handover Bundle',
                sub: 'Border + watermark + manifest ZIP',
                hint: 'Adds border/shadow frame, CLIENT PROOF stamp, and structured batch naming.',
                steps: [
                    { type: 'Border & Shadow', config: { padding: '28', borderWidth: '3', borderColor: '#EE1C4B', shadowBlur: '22' } },
                    { type: 'Watermark', config: { wmType: 'text', text: 'CLIENT PROOF', fontStyle: 'JetBrains Mono', fontSize: '26', fontColor: '#ffffff', logoScale: '20', position: 'bottom-right', padding: '28', opacity: '75' } },
                    { type: 'Smart Batch Rename', config: { template: 'proof_{name}_{index:001}' } }
                ]
            },
            {
                id: 'recipe_duotone_editorial',
                title: 'Crimson Duotone & Contact Sheet',
                sub: 'Duotone LUT + rounded corners + grid',
                hint: 'Applies HeinPop red duotone LUT, rounded corners, and builds a 2-column contact sheet.',
                steps: [
                    { type: 'Duotone / LUT', config: { primaryColor: '#121218', secondaryColor: '#EE1C4B', intensity: '80', vignette: '25' } },
                    { type: 'Round Corner', config: { radius: '32', unit: 'px' } },
                    { type: 'Contact Sheet', config: { cols: '2', gap: '16', bgColor: '#050505' } }
                ]
            }
        ];

        function applyOneClickRecipe(recipeId) {
            const recipe = ONE_CLICK_RECIPES.find((r) => r.id === recipeId);
            if (!recipe) return;
            applyPipelineBlueprint(recipe.steps, recipe.title);
            if (recipe.safeZone) {
                setSafeZoneGuide(recipe.safeZone);
                const sel = document.getElementById('safe-zone-select');
                if (sel) sel.value = recipe.safeZone;
            }
            setAIAssistantOutput(`Applied One-Click Recipe: "${recipe.title}"\n${recipe.sub}`);
        }

        const workspaceLayoutState = {
            presetId: 'preset:clean_studio',
            toolboxWidth: 266,
            inspectorWidth: 316,
            bottomDockHeight: 274,
            toolboxOpen: true,
            inspectorOpen: true,
            bottomDockOpen: true,
            bottomDockMode: 'both',
            focusMode: false
        };

        const BUILTIN_FIELD_PRESETS = {
            'preset:clean_studio': {
                id: 'preset:clean_studio',
                name: 'Clean Toggle Studio',
                layout: {
                    toolboxWidth: 266,
                    inspectorWidth: 316,
                    bottomDockHeight: 274,
                    toolboxOpen: true,
                    inspectorOpen: true,
                    bottomDockOpen: true,
                    bottomDockMode: 'both',
                    focusMode: false
                }
            },
            'preset:graph_only': {
                id: 'preset:graph_only',
                name: 'Graph Focus (Clutter-Free)',
                layout: {
                    toolboxOpen: false,
                    inspectorOpen: false,
                    bottomDockOpen: false,
                    focusMode: true
                }
            },
            'preset:node_tuning': {
                id: 'preset:node_tuning',
                name: 'Node & AI Tuning',
                layout: {
                    toolboxWidth: 248,
                    inspectorWidth: 348,
                    bottomDockHeight: 196,
                    toolboxOpen: true,
                    inspectorOpen: true,
                    bottomDockOpen: true,
                    bottomDockMode: 'console',
                    focusMode: false
                }
            },
            'preset:preview_stage': {
                id: 'preset:preview_stage',
                name: 'Preview Stage Focus',
                layout: {
                    toolboxWidth: 230,
                    inspectorWidth: 280,
                    bottomDockHeight: 350,
                    toolboxOpen: false,
                    inspectorOpen: false,
                    bottomDockOpen: true,
                    bottomDockMode: 'preview',
                    focusMode: false
                }
            }
        };

        async function captureCurrentWorkspacePreset(name) {
            const cleanName = String(name || '').trim() || `Custom Preset ${customUserPresets.length + 1}`;
            const presetObj = {
                id: `custom:${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: cleanName,
                savedAt: new Date().toISOString(),
                layout: { ...workspaceLayoutState },
                graph: {
                    nodesData: JSON.parse(JSON.stringify(nodesData)),
                    nodePositions: JSON.parse(JSON.stringify(nodePositions)),
                    groupFrames: JSON.parse(JSON.stringify(groupFrames)),
                    connections: JSON.parse(JSON.stringify(connections))
                }
            };
            customUserPresets.unshift(presetObj);
            await persistAllStudioDataToCloudAndLocal();
            workspaceLayoutState.presetId = presetObj.id;
            renderPresetSelector();
            renderSidebarAndToolbox();
            logMessage(`> [PRESET] Saved custom preset "${cleanName}".`);
        }

        function quickSaveCustomPresetFromBar() {
            const inp = document.getElementById('new-custom-preset-name');
            const name = inp && inp.value.trim() ? inp.value.trim() : `Preset #${customUserPresets.length + 1}`;
            captureCurrentWorkspacePreset(name);
            if (inp) inp.value = '';
        }

        function saveCustomPresetFromInput() {
            const inp = document.getElementById('new-custom-preset-name');
            const name = inp && inp.value.trim() ? inp.value.trim() : `Preset #${customUserPresets.length + 1}`;
            captureCurrentWorkspacePreset(name);
            if (inp) inp.value = '';
        }

        async function renameCustomPreset(presetId) {
            const item = customUserPresets.find((p) => p.id === presetId);
            if (!item) return;
            item.name = `${item.name} (Updated)`;
            item.savedAt = new Date().toISOString();
            await persistAllStudioDataToCloudAndLocal();
            renderPresetSelector();
            renderSidebarAndToolbox();
            logMessage(`> [PRESET] Renamed preset to "${item.name}".`);
        }

        async function deleteCustomPreset(presetId) {
            const idx = customUserPresets.findIndex((p) => p.id === presetId);
            if (idx === -1) return;
            const removed = customUserPresets[idx].name;
            customUserPresets.splice(idx, 1);
            await persistAllStudioDataToCloudAndLocal();
            if (workspaceLayoutState.presetId === presetId) {
                workspaceLayoutState.presetId = 'preset:clean_studio';
            }
            renderPresetSelector();
            renderSidebarAndToolbox();
            logMessage(`> [PRESET] Removed custom preset "${removed}".`);
        }

        function applyWorkspacePresetById(presetId) {
            if (!presetId) return;
            const preset = BUILTIN_FIELD_PRESETS[presetId] || customUserPresets.find((p) => p.id === presetId);
            if (!preset) return;

            workspaceLayoutState.presetId = preset.id;
            if (preset.layout) Object.assign(workspaceLayoutState, preset.layout);

            if (preset.graph && preset.graph.nodesData) {
                pushHistorySnapshot();
                const nextNodes = {};
                const nextPos = {};
                Object.entries(preset.graph.nodesData).forEach(([id, entry], idx) => {
                    if (entry && entry.type && nodeRegistry[entry.type]) {
                        nextNodes[id] = {
                            type: entry.type,
                            config: { ...nodeRegistry[entry.type].defaultConfig, ...(entry.config || {}) }
                        };
                        nextPos[id] = preset.graph.nodePositions?.[id] || { left: 32 + idx * 270, top: 88 };
                    }
                });
                nodesData = nextNodes;
                nodePositions = nextPos;
                groupFrames = Array.isArray(preset.graph.groupFrames) ? JSON.parse(JSON.stringify(preset.graph.groupFrames)) : [];
                connections = Array.isArray(preset.graph.connections)
                    ? preset.graph.connections.filter((c) => nodesData[c.from] && nodesData[c.to])
                    : [];
                nodeStatusMap = {};
                if (pinnedPreviewNodeId && !nodesData[pinnedPreviewNodeId]) pinnedPreviewNodeId = null;
                renderInitialNodesOnCanvas();
                updatePinPreviewUI();
            }

            applyWorkspaceLayoutDOM();
            renderPresetSelector();
            renderSidebarAndToolbox();
            scheduleLivePreview();
            logMessage(`> [WORKSPACE] Switched to "${preset.name}".`);
        }

        function applyWorkspaceLayoutDOM() {
            const toolbox = document.getElementById('toolbox-container');
            const inspector = document.getElementById('inspector-drawer');
            const bottomDock = document.getElementById('bottom-preview-console-dock');
            const leftSplit = document.getElementById('left-splitter');
            const rightSplit = document.getElementById('right-splitter');
            const bottomSplit = document.getElementById('bottom-splitter');
            const mobileBackdrop = document.getElementById('drawer-mobile-backdrop');

            const previewCol = document.getElementById('preview-stage-col');
            const consoleCol = document.getElementById('console-log-col');
            const isCompactViewport = window.innerWidth <= 1024;

            if (toolbox) {
                toolbox.style.width = `${workspaceLayoutState.toolboxWidth}px`;
                toolbox.classList.toggle('collapsed', !workspaceLayoutState.toolboxOpen);
            }
            if (inspector) {
                inspector.style.width = `${workspaceLayoutState.inspectorWidth}px`;
                inspector.classList.toggle('collapsed', !workspaceLayoutState.inspectorOpen);
            }
            if (bottomDock) {
                bottomDock.style.height = `${workspaceLayoutState.bottomDockHeight}px`;
                bottomDock.classList.toggle('collapsed', !workspaceLayoutState.bottomDockOpen);
            }

            if (mobileBackdrop) {
                const showOverlayBackdrop = isCompactViewport && (workspaceLayoutState.toolboxOpen || workspaceLayoutState.inspectorOpen);
                mobileBackdrop.classList.toggle('visible', showOverlayBackdrop);
            }

            if (leftSplit) leftSplit.classList.toggle('hidden-splitter', !workspaceLayoutState.toolboxOpen);
            if (rightSplit) rightSplit.classList.toggle('hidden-splitter', !workspaceLayoutState.inspectorOpen);
            if (bottomSplit) bottomSplit.classList.toggle('hidden-splitter', !workspaceLayoutState.bottomDockOpen);

            const mode = workspaceLayoutState.bottomDockMode || 'both';
            if (previewCol) previewCol.classList.toggle('hidden-sub', mode === 'console');
            if (consoleCol) consoleCol.classList.toggle('hidden-sub', mode === 'preview');

            ['both', 'preview', 'console'].forEach((m) => {
                const tabBtn = document.getElementById(`dock-tab-${m}`);
                if (tabBtn) tabBtn.classList.toggle('active', mode === m);
            });

            document.getElementById('btn-toggle-toolbox')?.classList.toggle('active', Boolean(workspaceLayoutState.toolboxOpen));
            document.getElementById('btn-toggle-inspector')?.classList.toggle('active', Boolean(workspaceLayoutState.inspectorOpen));
            document.getElementById('btn-toggle-bottom-dock')?.classList.toggle('active', Boolean(workspaceLayoutState.bottomDockOpen));
            document.getElementById('btn-focus-graph')?.classList.toggle('active', Boolean(workspaceLayoutState.focusMode));

            document.getElementById('quick-pill-toolbox')?.classList.toggle('active', Boolean(workspaceLayoutState.toolboxOpen));
            document.getElementById('quick-pill-inspector')?.classList.toggle('active', Boolean(workspaceLayoutState.inspectorOpen));
            document.getElementById('quick-pill-bottom')?.classList.toggle('active', Boolean(workspaceLayoutState.bottomDockOpen));
            document.getElementById('quick-pill-focus')?.classList.toggle('active', Boolean(workspaceLayoutState.focusMode));

            redrawLines();
            drawMinimap();
            updateSafeZoneOverlay();
            if (previewViewMode === 'split' && workspaceLayoutState.bottomDockOpen && mode !== 'console') {
                const rangeEl = document.getElementById('split-range');
                setTimeout(() => updateSplitDivider(rangeEl ? rangeEl.value : 50), 30);
            }
        }

        function syncFocusModeFlag() {
            workspaceLayoutState.focusMode = (
                !workspaceLayoutState.toolboxOpen &&
                !workspaceLayoutState.inspectorOpen &&
                !workspaceLayoutState.bottomDockOpen
            );
        }

        function closeMobileOverlayDrawers() {
            if (window.innerWidth <= 1024) {
                workspaceLayoutState.toolboxOpen = false;
                workspaceLayoutState.inspectorOpen = false;
                syncFocusModeFlag();
                applyWorkspaceLayoutDOM();
            }
        }

        function toggleMobileOverflowMenu(e) {
            if (e) e.stopPropagation();
            document.getElementById('mobile-overflow-popover')?.classList.toggle('open');
        }

        function closeMobileOverflowMenu() {
            document.getElementById('mobile-overflow-popover')?.classList.remove('open');
        }

        document.addEventListener('click', () => {
            closeMobileOverflowMenu();
        });

        function toggleToolboxPanel(forceVal) {
            const next = typeof forceVal === 'boolean' ? forceVal : !workspaceLayoutState.toolboxOpen;
            workspaceLayoutState.toolboxOpen = next;
            if (next && window.innerWidth <= 1024) {
                workspaceLayoutState.inspectorOpen = false;
            }
            syncFocusModeFlag();
            applyWorkspaceLayoutDOM();
        }

        function toggleInspectorPanel(forceVal) {
            const next = typeof forceVal === 'boolean' ? forceVal : !workspaceLayoutState.inspectorOpen;
            workspaceLayoutState.inspectorOpen = next;
            if (next && window.innerWidth <= 1024) {
                workspaceLayoutState.toolboxOpen = false;
            }
            syncFocusModeFlag();
            applyWorkspaceLayoutDOM();
        }

        function toggleBottomDockPanel(forceVal) {
            workspaceLayoutState.bottomDockOpen = typeof forceVal === 'boolean' ? forceVal : !workspaceLayoutState.bottomDockOpen;
            syncFocusModeFlag();
            applyWorkspaceLayoutDOM();
        }

        function setBottomDockMode(mode) {
            workspaceLayoutState.bottomDockMode = mode;
            workspaceLayoutState.bottomDockOpen = true;
            syncFocusModeFlag();
            applyWorkspaceLayoutDOM();
        }

        function toggleGraphFocusMode() {
            const enteringFocus = !(
                !workspaceLayoutState.toolboxOpen &&
                !workspaceLayoutState.inspectorOpen &&
                !workspaceLayoutState.bottomDockOpen
            );
            if (enteringFocus) {
                workspaceLayoutState.toolboxOpen = false;
                workspaceLayoutState.inspectorOpen = false;
                workspaceLayoutState.bottomDockOpen = false;
                workspaceLayoutState.focusMode = true;
            } else {
                workspaceLayoutState.toolboxOpen = true;
                workspaceLayoutState.inspectorOpen = true;
                workspaceLayoutState.bottomDockOpen = true;
                workspaceLayoutState.focusMode = false;
            }
            applyWorkspaceLayoutDOM();
            fitCanvasToView();
        }

        function renderPresetSelector() {
            const builtinGroup = document.getElementById('builtin-preset-group');
            const customGroup = document.getElementById('custom-preset-group');
            if (!builtinGroup || !customGroup) return;

            builtinGroup.innerHTML = Object.values(BUILTIN_FIELD_PRESETS)
                .map((p) => `<option value="${escapeAttr(p.id)}" ${workspaceLayoutState.presetId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`)
                .join('');

            if (customUserPresets.length) {
                customGroup.innerHTML = customUserPresets
                    .map((p) => `<option value="${escapeAttr(p.id)}" ${workspaceLayoutState.presetId === p.id ? 'selected' : ''}>★ ${escapeHtml(p.name)}</option>`)
                    .join('');
            } else {
                customGroup.innerHTML = `<option value="" disabled>(No saved custom presets)</option>`;
            }
        }

        function initPanelSplitters() {
            const leftSplit = document.getElementById('left-splitter');
            const rightSplit = document.getElementById('right-splitter');
            const bottomSplit = document.getElementById('bottom-splitter');
            let dragMode = null;

            const onMove = (e) => {
                if (!dragMode) return;
                if (dragMode === 'left') {
                    workspaceLayoutState.toolboxOpen = true;
                    workspaceLayoutState.toolboxWidth = Math.max(205, Math.min(420, e.clientX));
                } else if (dragMode === 'right') {
                    workspaceLayoutState.inspectorOpen = true;
                    workspaceLayoutState.inspectorWidth = Math.max(230, Math.min(460, window.innerWidth - e.clientX));
                } else if (dragMode === 'bottom') {
                    workspaceLayoutState.bottomDockOpen = true;
                    const maxDockH = Math.max(160, Math.round(window.innerHeight * 0.65));
                    workspaceLayoutState.bottomDockHeight = Math.max(135, Math.min(maxDockH, window.innerHeight - e.clientY));
                }
                syncFocusModeFlag();
                applyWorkspaceLayoutDOM();
            };

            const onUp = () => {
                if (!dragMode) return;
                document.querySelectorAll('.panel-splitter, .horizontal-splitter').forEach((s) => s.classList.remove('dragging'));
                dragMode = null;
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };

            const attach = (el, mode) => {
                if (!el) return;
                el.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    dragMode = mode;
                    el.classList.add('dragging');
                    document.addEventListener('mousemove', onMove);
                    document.addEventListener('mouseup', onUp);
                });
            };

            attach(leftSplit, 'left');
            attach(rightSplit, 'right');
            attach(bottomSplit, 'bottom');
        }

        /* =====================================================================
           6. GRAPH STATE, GROUP FRAMES, DUPLICATION, UNDO/REDO & MINIMAP
           ===================================================================== */
        let nodesData = {
            'node-1': { type: 'Asset Upload', config: { ...nodeRegistry['Asset Upload'].defaultConfig } },
            'node-2': { type: 'Auto Aspect Fit', config: { ...nodeRegistry['Auto Aspect Fit'].defaultConfig } },
            'node-3': { type: 'Watermark', config: { ...nodeRegistry['Watermark'].defaultConfig } },
            'node-4': { type: 'Smart Batch Rename', config: { ...nodeRegistry['Smart Batch Rename'].defaultConfig } },
            'node-5': { type: 'ZIP Archive', config: { ...nodeRegistry['ZIP Archive'].defaultConfig } }
        };

        let nodePositions = {
            'node-1': { left: 32, top: 88 },
            'node-2': { left: 302, top: 88 },
            'node-3': { left: 572, top: 88 },
            'node-4': { left: 842, top: 88 },
            'node-5': { left: 1112, top: 88 }
        };

        let groupFrames = [
            {
                id: 'frame-1',
                title: 'Batch Transform & Brand Stage',
                note: 'Smart fit + watermark + batch pattern',
                left: 270,
                top: 38,
                width: 800,
                height: 205
            }
        ];

        let connections = [
            { id: 'c-1', from: 'node-1', fromPort: 'out', to: 'node-2', toPort: 'in' },
            { id: 'c-2', from: 'node-2', fromPort: 'out', to: 'node-3', toPort: 'in' },
            { id: 'c-3', from: 'node-3', fromPort: 'out', to: 'node-4', toPort: 'in' },
            { id: 'c-4', from: 'node-4', fromPort: 'out', to: 'node-5', toPort: 'in' }
        ];

        let nodeStatusMap = {};
        let selectedNodeId = null;
        let selectedWireId = null;
        let selectedFrameId = null;

        let historyStack = [];
        let redoStack = [];
        let isApplyingHistory = false;

        function snapshotGraphState() {
            return JSON.stringify({ nodesData, nodePositions, groupFrames, connections });
        }

        function pushHistorySnapshot() {
            if (isApplyingHistory) return;
            const snap = snapshotGraphState();
            if (historyStack.length && historyStack[historyStack.length - 1] === snap) return;
            historyStack.push(snap);
            if (historyStack.length > 45) historyStack.shift();
            redoStack = [];
            updateUndoRedoButtons();
        }

        function applyGraphSnapshot(snapStr) {
            if (!snapStr) return;
            isApplyingHistory = true;
            try {
                const parsed = JSON.parse(snapStr);
                nodesData = parsed.nodesData || {};
                nodePositions = parsed.nodePositions || {};
                groupFrames = Array.isArray(parsed.groupFrames) ? parsed.groupFrames : [];
                connections = Array.isArray(parsed.connections) ? parsed.connections : [];
                selectedWireId = null;
                selectedFrameId = null;
                if (pinnedPreviewNodeId && !nodesData[pinnedPreviewNodeId]) {
                    pinnedPreviewNodeId = null;
                }
                renderInitialNodesOnCanvas();
                updatePinPreviewUI();
                scheduleLivePreview();
            } finally {
                isApplyingHistory = false;
                updateUndoRedoButtons();
            }
        }

        function undoHistory() {
            if (!historyStack.length) return;
            redoStack.push(snapshotGraphState());
            applyGraphSnapshot(historyStack.pop());
            logMessage('> [HISTORY] Undo.');
        }

        function redoHistory() {
            if (!redoStack.length) return;
            historyStack.push(snapshotGraphState());
            applyGraphSnapshot(redoStack.pop());
            logMessage('> [HISTORY] Redo.');
        }

        function updateUndoRedoButtons() {
            const uBtn = document.getElementById('btn-undo');
            const rBtn = document.getElementById('btn-redo');
            if (uBtn) uBtn.disabled = historyStack.length === 0;
            if (rBtn) rBtn.disabled = redoStack.length === 0;
        }

        let nodeCounter = 5;
        function generateUniqueNodeId() {
            nodeCounter += 1;
            let id = `node-${nodeCounter}-${Date.now().toString(36).slice(-3)}`;
            while (nodesData[id]) {
                nodeCounter += 1;
                id = `node-${nodeCounter}-${Math.random().toString(36).slice(2, 5)}`;
            }
            return id;
        }

        function duplicateSelectedNode() {
            const targetId = selectedNodeId || Object.keys(nodesData)[0];
            if (!targetId || !nodesData[targetId]) return;
            const src = nodesData[targetId];
            const srcPos = nodePositions[targetId] || { left: 100, top: 100 };

            pushHistorySnapshot();
            const newId = generateUniqueNodeId();
            nodesData[newId] = {
                type: src.type,
                config: JSON.parse(JSON.stringify(src.config || {}))
            };
            nodePositions[newId] = {
                left: srcPos.left + 36,
                top: srcPos.top + 56
            };

            const outWire = connections.find((c) => c.from === targetId);
            if (outWire && nodesData[outWire.to]) {
                connections.push({
                    id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    from: newId,
                    fromPort: outWire.fromPort || 'out',
                    to: outWire.to,
                    toPort: outWire.toPort || 'in',
                    wireType: outWire.wireType
                });
            }

            renderInitialNodesOnCanvas();
            selectNode(newId);
            scheduleLivePreview();
            logMessage(`> [DUPLICATE] Duplicated ${src.type} (${newId}).`);
        }

        function selectAllNodesOnCanvas() {
            const ids = Object.keys(nodesData);
            if (!ids.length) return;
            document.querySelectorAll('.node-card').forEach((el) => el.classList.add('selected'));
            if (!selectedNodeId || !nodesData[selectedNodeId]) {
                selectNode(ids[0]);
            }
            drawMinimap();
            logMessage(`> [SELECT] Selected ${ids.length} node(s).`);
        }

        /* =====================================================================
           7. TOOLBOX RENDERING (ACCOUNT, RECIPES, PRESETS, GROUP BUILDER & NODES)
           ===================================================================== */
        function renderSidebarAndToolbox() {
            const container = document.getElementById('toolbox-container');
            if (!container) return;

            const drawerTopHtml = `
                <div class="panel-drawer-header">
                    <span class="panel-drawer-title">
                        <span class="material-symbols-outlined" style="font-size:15px; color:var(--accent);">widgets</span>
                        <span>Node Toolbox</span>
                    </span>
                    <button class="icon-micro-btn" onclick="toggleToolboxPanel(false)">
                        <span class="material-symbols-outlined" style="font-size:14px;">close</span>
                    </button>
                </div>
            `;

            const accountHtml = `
                <div class="sidebar-heading-row">
                    <h3 data-hint="Creator profile and Firestore cloud sync status.">Studio Account</h3>
                    <span class="account-pill ${studioAccountState.signedIn ? 'cloud-live' : ''}" data-hint="Current workspace sync mode.">${escapeHtml(studioAccountState.cloudSyncStatus)}</span>
                </div>
                <div class="studio-card-box" data-hint="Set your creator name and handle for export manifests and sync custom groups/presets.">
                    <input type="text" class="save-preset-input" id="account-name-input" value="${escapeAttr(studioAccountState.displayName)}" placeholder="Creator / Studio Name" data-hint="Creator or studio display name included in ZIP manifests.">
                    <input type="text" class="save-preset-input" id="account-handle-input" value="${escapeAttr(studioAccountState.handle)}" placeholder="@handle" data-hint="Creator handle or team tag.">
                    <div class="action-btn-row">
                        <button class="icon-micro-btn" style="flex:1; justify-content:center; padding:4px;" onclick="syncAccountProfile()" data-hint="Save creator profile and sync custom groups/presets.">Save &amp; Sync</button>
                    </div>
                </div>
            `;

            const recipesHtml = `
                <div class="sidebar-heading-row"><h3 data-hint="One-click starter image workflows for social packs, stories, and client proofs.">One-Click Recipes</h3></div>
                <div class="recipe-chip-grid">
                    ${ONE_CLICK_RECIPES.map((r) => `
                        <button class="recipe-chip-btn" onclick="applyOneClickRecipe('${escapeAttr(r.id)}')" data-hint="${escapeAttr(r.hint || r.sub)}">
                            <span>${escapeHtml(r.title)}</span>
                            <span class="recipe-chip-sub">Apply</span>
                        </button>
                    `).join('')}
                </div>
            `;

            let presetsHtml = `
                <div class="sidebar-heading-row">
                    <h3 data-hint="Save and recall custom workspace layouts and node graphs.">Custom Presets</h3>
                    <button class="icon-micro-btn" onclick="saveCustomPresetFromInput()" data-hint="Save current panel layout and graph as a custom preset.">+ Save</button>
                </div>
                <div class="save-preset-form">
                    <input type="text" class="save-preset-input" id="new-custom-preset-name" placeholder="Preset label..." data-hint="Enter a name for your custom workspace preset.">
                    <button class="icon-micro-btn" onclick="saveCustomPresetFromInput()" data-hint="Save custom preset.">Save</button>
                </div>
            `;

            if (customUserPresets.length) {
                presetsHtml += `<div style="display:flex; flex-direction:column; gap:4px; margin-top:4px;">`;
                customUserPresets.forEach((p) => {
                    const active = workspaceLayoutState.presetId === p.id ? 'active-custom' : '';
                    const count = p.graph?.nodesData ? Object.keys(p.graph.nodesData).length : 0;
                    presetsHtml += `
                        <div class="custom-preset-card ${active}" data-hint="Custom preset: ${escapeAttr(p.name)} (${count} nodes). Click title to apply.">
                            <div class="custom-preset-header">
                                <span class="custom-preset-name" onclick="applyWorkspacePresetById('${escapeAttr(p.id)}')" data-hint="Apply preset '${escapeAttr(p.name)}'.">${escapeHtml(p.name)}</span>
                                <div class="custom-preset-actions">
                                    <button class="preset-act-btn" onclick="applyWorkspacePresetById('${escapeAttr(p.id)}')" data-hint="Apply this custom preset."><span class="material-symbols-outlined">play_arrow</span></button>
                                    <button class="preset-act-btn" onclick="renameCustomPreset('${escapeAttr(p.id)}')" data-hint="Mark preset as updated."><span class="material-symbols-outlined">edit</span></button>
                                    <button class="preset-act-btn danger" onclick="deleteCustomPreset('${escapeAttr(p.id)}')" data-hint="Delete this custom preset."><span class="material-symbols-outlined">delete</span></button>
                                </div>
                            </div>
                            <span class="custom-preset-meta mono">${count} nodes</span>
                        </div>
                    `;
                });
                presetsHtml += `</div>`;
            }

            let groupBuilderHtml = `
                <div class="sidebar-heading-row">
                    <h3 data-hint="Package multiple image steps into a reusable Custom Node Group.">Custom Node Groups</h3>
                    <button class="icon-micro-btn" onclick="buildCustomNodeGroupFromGraph()" data-hint="Package current graph steps into a reusable group node.">+ Group</button>
                </div>
                <div class="studio-card-box" data-hint="Create or insert reusable multi-step custom node groups.">
                    <div class="save-preset-form">
                        <input type="text" class="save-preset-input" id="custom-group-name-input" placeholder="New group name..." data-hint="Name for the new Custom Node Group.">
                        <button class="icon-micro-btn" onclick="buildCustomNodeGroupFromGraph()" data-hint="Save current pipeline steps as a reusable group node.">Save</button>
                    </div>
                    ${customNodeGroups.length ? customNodeGroups.map((g) => `
                        <div class="custom-preset-card" data-hint="Custom group '${escapeAttr(g.name)}' with ${(g.steps || []).length} steps. Click to add to canvas.">
                            <div class="custom-preset-header">
                                <span class="custom-preset-name" onclick="createNodeFromRegistry('Group: ${escapeAttr(g.name)}')" data-hint="Spawn node for group '${escapeAttr(g.name)}'.">${escapeHtml(g.name)}</span>
                                <div class="custom-preset-actions">
                                    <button class="preset-act-btn" onclick="createNodeFromRegistry('Group: ${escapeAttr(g.name)}')" data-hint="Insert this custom group node onto the canvas."><span class="material-symbols-outlined">add_box</span></button>
                                    <button class="preset-act-btn danger" onclick="deleteCustomNodeGroup('${escapeAttr(g.id)}')" data-hint="Remove this custom node group."><span class="material-symbols-outlined">delete</span></button>
                                </div>
                            </div>
                            <span class="custom-preset-meta mono">${(g.steps || []).length} steps · ${escapeHtml(g.owner || '@local')}</span>
                        </div>
                    `).join('') : `<span class="custom-preset-meta">Packages transform/style nodes into a reusable group node.</span>`}
                </div>
            `;

            const frameToolHtml = `
                <div class="sidebar-heading-row"><h3 data-hint="Visual containers and sticky notes for organizing canvas zones.">Canvas Regions</h3></div>
                <div class="toolbox-item" onclick="createGroupFrame()" data-hint="Add a resizable Group Frame / sticky note on the canvas (Shortcut: G).">
                    <span class="toolbox-item-left">
                        <span class="material-symbols-outlined">dashboard_customize</span>
                        <span>Group Frame / Note</span>
                    </span>
                    <span class="shortcut-hint-badge">G</span>
                </div>
            `;

            const nodeHints = {
                'Asset Upload': 'Trigger: Load batch images from disk into the workflow.',
                'Image Resize': 'Transform: Resize batch images to exact pixel dimensions and export format.',
                'Round Corner': 'Transform: Apply rounded corners in pixels or percentage.',
                'Image Crop': 'Transform: Center-crop images to a target aspect ratio.',
                'Smart Canvas': 'Social Preset: Fit assets onto standard Instagram, Vertical 9:16, Banner, or Social Post sizes.',
                'Auto Aspect Fit': 'Smart Fit: Automatically adapt portrait, landscape, or square assets using blur fill, cover crop, or padding.',
                'Platform Multi-Export': 'Multi-Size Pack: Generate multiple social aspect sizes organized into platform folders.',
                'Watermark': 'Overlay: Stamp text or logo watermark with 9-grid anchor position and opacity.',
                'Caption Overlay': 'Overlay: Add a styled promo/headline badge pill at top, center, or bottom.',
                'Border & Shadow': 'Style: Add outer padding, colored border stroke, and drop shadow.',
                'Color Filter': 'Color: Adjust brightness, contrast, saturation, grayscale, or sepia.',
                'Duotone / LUT': 'Color Grade: Blend two-tone duotone colors with radial vignette.',
                'Branch Filter': 'Logic Branch: Split batch stream by orientation (Landscape/Portrait/Square) or minimum width.',
                'Smart Batch Rename': 'Batch Naming: Rename files using {name}, {index:001}, {date}, and {w}x{h} tokens.',
                'File Rename': 'Batch Naming: Prepend prefix and append suffix to filenames.',
                'Compression Optimizer': 'Compression: Optimize JPEG/WebP/PNG quality and optional solid background alpha fill.',
                'Contact Sheet': 'Contact Sheet: Arrange batch images into a 2, 3, or 4 column proof grid.',
                'ZIP Archive': 'Export Bundle: Package all processed images and JSON/TXT handover manifests into a downloadable ZIP.'
            };

            const categories = ['Triggers', 'Transform', 'Social & Marketing', 'Overlay & Style', 'Logic & Batch', 'Custom Groups', 'Export'];
            let nodesHtml = '';
            for (const cat of categories) {
                const entries = Object.entries(nodeRegistry).filter(([, def]) => def.category === cat);
                if (!entries.length) continue;
                nodesHtml += `<div class="sidebar-heading-row"><h3 data-hint="${escapeAttr(cat)} nodes">${escapeHtml(cat)}</h3></div>`;
                for (const [name, def] of entries) {
                    const hText = nodeHints[name] || (def.isCustomGroup ? `Custom Node Group: ${name}. Click to add to canvas.` : `Add ${name} node to canvas.`);
                    nodesHtml += `
                        <div class="toolbox-item" onclick="createNodeFromRegistry('${escapeAttr(name)}')" data-hint="${escapeAttr(hText)}">
                            <span class="toolbox-item-left">
                                <span class="material-symbols-outlined">${def.icon}</span>
                                <span>${escapeHtml(name)}</span>
                            </span>
                            ${def.isCustomGroup ? `<span class="toolbox-badge">GRP</span>` : ''}
                        </div>
                    `;
                }
            }

            const legendHtml = `
                <div class="port-legend-box" data-hint="Typed port color legend: Image (Red), Branch (Sky Blue), Params (Blue), Archive (Emerald).">
                    <div class="legend-item" data-hint="Image stream port"><span class="legend-swatch" style="background:var(--port-image)"></span><span>Image</span></div>
                    <div class="legend-item" data-hint="Branch filter routing port"><span class="legend-swatch" style="background:var(--port-filter)"></span><span>Branch</span></div>
                    <div class="legend-item" data-hint="Parameter port"><span class="legend-swatch" style="background:var(--port-param)"></span><span>Params</span></div>
                    <div class="legend-item" data-hint="Archive / bundle output port"><span class="legend-swatch" style="background:var(--port-archive)"></span><span>Archive</span></div>
                </div>
            `;

            container.innerHTML = drawerTopHtml + accountHtml + recipesHtml + presetsHtml + groupBuilderHtml + frameToolHtml + nodesHtml + legendHtml;
        }

        /* Quick Node Search Popover */
        let quickSpawnPos = null;
        let quickIndex = 0;

        function openQuickNodeMenu(e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }
            closeStudioModal();
            closeAIStudioModal();
            closeLoginModal();
            const menu = document.getElementById('quick-node-menu');
            const input = document.getElementById('quick-node-search');
            const canvasEl = document.getElementById('canvas');
            if (!menu || !input) return;

            if (e && typeof e.clientX === 'number' && canvasEl) {
                const cRect = canvasEl.getBoundingClientRect();
                quickSpawnPos = {
                    left: Math.round((e.clientX - cRect.left - panX) / scale),
                    top: Math.round((e.clientY - cRect.top - panY) / scale)
                };
                menu.style.left = `${Math.min(window.innerWidth - 278, Math.max(8, e.clientX))}px`;
                menu.style.top = `${Math.min(window.innerHeight - 355, Math.max(60, e.clientY))}px`;
            } else {
                quickSpawnPos = null;
                menu.style.left = '286px';
                menu.style.top = '104px';
            }

            quickIndex = 0;
            input.value = '';
            menu.classList.add('open');
            filterQuickNodeList();
            setTimeout(() => input.focus(), 10);
        }

        function closeQuickNodeMenu() {
            const menu = document.getElementById('quick-node-menu');
            if (menu) menu.classList.remove('open');
            quickSpawnPos = null;
        }

        function filterQuickNodeList() {
            const input = document.getElementById('quick-node-search');
            const listEl = document.getElementById('quick-node-list');
            if (!input || !listEl) return;

            const q = input.value.trim().toLowerCase();
            const matches = Object.entries(nodeRegistry).filter(([name, def]) =>
                name.toLowerCase().includes(q) || def.category.toLowerCase().includes(q)
            );

            if (!matches.length) {
                listEl.innerHTML = `<div style="padding:0.5rem; font-size:0.68rem; color:var(--text-deep-muted);">No node found</div>`;
                return;
            }
            if (quickIndex >= matches.length) quickIndex = 0;

            listEl.innerHTML = matches.map(([name, def], idx) => `
                <div class="quick-search-item ${idx === quickIndex ? 'active' : ''}" onclick="spawnNodeFromQuickMenu('${escapeAttr(name)}')">
                    <span style="display:flex; align-items:center; gap:6px;">
                        <span class="material-symbols-outlined" style="font-size:15px; color:var(--accent);">${def.icon}</span>
                        <span>${escapeHtml(name)}</span>
                    </span>
                    <span class="quick-search-cat">${escapeHtml(def.category)}</span>
                </div>
            `).join('');
        }

        function handleQuickNodeKeydown(e) {
            const input = document.getElementById('quick-node-search');
            const q = (input?.value || '').trim().toLowerCase();
            const matches = Object.keys(nodeRegistry).filter((name) =>
                name.toLowerCase().includes(q) || nodeRegistry[name].category.toLowerCase().includes(q)
            );

            if (e.key === 'Escape') {
                e.preventDefault();
                closeQuickNodeMenu();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (matches.length) {
                    quickIndex = (quickIndex + 1) % matches.length;
                    filterQuickNodeList();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (matches.length) {
                    quickIndex = (quickIndex - 1 + matches.length) % matches.length;
                    filterQuickNodeList();
                }
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (matches[quickIndex]) spawnNodeFromQuickMenu(matches[quickIndex]);
            }
        }

        function spawnNodeFromQuickMenu(typeName) {
            const pos = quickSpawnPos ? { ...quickSpawnPos } : null;
            closeQuickNodeMenu();
            createNodeFromRegistry(typeName, pos);
        }

        document.addEventListener('mousedown', (e) => {
            const menu = document.getElementById('quick-node-menu');
            if (menu && menu.classList.contains('open') && !menu.contains(e.target)) {
                closeQuickNodeMenu();
            }
        });

        /* =====================================================================
           8. COMMAND PALETTE & KEYBOARD SHORTCUTS MODAL (? or Ctrl/Cmd + K)
           ===================================================================== */
        let activeModalTab = 'palette';
        let paletteSelectedIndex = 0;

        const KEYBOARD_SHORTCUT_REFERENCE = [
            { keys: ['⇧', 'A'], desc: 'Quick Add Node menu at cursor' },
            { keys: ['Ctrl/⌘', 'K'], desc: 'Open Command Palette' },
            { keys: ['?'], desc: 'Open Keyboard Shortcuts guide' },
            { keys: ['Ctrl/⌘', 'Z'], desc: 'Undo graph or layout change' },
            { keys: ['Ctrl/⌘', 'Y'], desc: 'Redo graph or layout change' },
            { keys: ['⇧', 'D'], desc: 'Duplicate selected node' },
            { keys: ['M'], desc: 'Mute / bypass selected node' },
            { keys: ['Del'], desc: 'Delete selected node, wire, or frame' },
            { keys: ['Ctrl/⌘', 'A'], desc: 'Select all nodes on canvas' },
            { keys: ['F'], desc: 'Fit graph to viewport' },
            { keys: ['0'], desc: 'Reset zoom to 100%' },
            { keys: ['Space', 'Drag'], desc: 'Temporary pan canvas' },
            { keys: ['H', 'Drag'], desc: 'Pan canvas (or Middle-Mouse drag)' },
            { keys: ['Ctrl/⌘', '↵'], desc: 'Run full workflow pipeline (also F5)' },
            { keys: ['P'], desc: 'Pin / unpin selected node in preview' },
            { keys: ['1', '2', '3'], desc: 'Preview mode: Split / After / Before' },
            { keys: ['G'], desc: 'Add Group Frame / Sticky Note' },
            { keys: ['Tab'], desc: 'Toggle Graph Focus (hide/show panels)' },
            { keys: ['Esc'], desc: 'Close menus/modals or clear selection' }
        ];

        function buildCommandPaletteActions() {
            const actions = [
                { id: 'act-run', title: 'Run Full Workflow Pipeline', sub: 'Execute all connected nodes & export ZIP manifest', icon: 'play_arrow', kbd: 'Ctrl+Enter', run: () => executeDesignWorkflow() },
                { id: 'act-ai-modal', title: 'Open HeinPop AI Studio Assistant', sub: 'Chat with HeinPop AI, build workflows & view history', icon: 'auto_awesome', kbd: '', run: () => openAIStudioModal() },
                { id: 'act-login', title: 'Open Google Sign-In Modal', sub: 'Sign in with Google to sync credits, chats & groups', icon: 'login', kbd: '', run: () => openLoginModal() },
                { id: 'act-toggle-toolbox', title: 'Toggle Left Toolbox Panel', sub: 'Show or hide node library, recipes & presets', icon: 'widgets', kbd: '', run: () => toggleToolboxPanel() },
                { id: 'act-toggle-inspector', title: 'Toggle Right Inspector & AI Panel', sub: 'Show or hide parameters & AI planner', icon: 'tune', kbd: '', run: () => toggleInspectorPanel() },
                { id: 'act-toggle-bottom', title: 'Toggle Bottom Preview & Log Dock', sub: 'Show or hide live preview & automation logs', icon: 'dock_to_bottom', kbd: '', run: () => toggleBottomDockPanel() },
                { id: 'act-focus', title: 'Toggle Graph Focus Mode', sub: 'Collapse all side/bottom panels for pure graph view', icon: 'fullscreen', kbd: 'Tab', run: () => toggleGraphFocusMode() },
                { id: 'act-quick-node', title: 'Quick Add Node Menu', sub: 'Search and spawn any image node', icon: 'add_circle', kbd: 'Shift+A', run: () => openQuickNodeMenu() },
                { id: 'act-dup', title: 'Duplicate Selected Node', sub: 'Clone node configuration with offset', icon: 'content_copy', kbd: 'Shift+D', run: () => duplicateSelectedNode() },
                { id: 'act-mute', title: 'Mute / Bypass Selected Node', sub: 'Pass assets through without applying node', icon: 'volume_off', kbd: 'M', run: () => toggleMuteSelectedNode() },
                { id: 'act-pin', title: 'Toggle Pin-to-Preview on Selected Node', sub: 'Inspect intermediate node output live', icon: 'push_pin', kbd: 'P', run: () => { if (selectedNodeId) togglePinPreviewNode(selectedNodeId); } },
                { id: 'act-frame', title: 'Add Group Frame / Sticky Note', sub: 'Organize pipeline stages on canvas', icon: 'dashboard_customize', kbd: 'G', run: () => createGroupFrame() },
                { id: 'act-group', title: 'Package Graph as Custom Node Group', sub: 'Save reusable multi-step node block', icon: 'account_tree', kbd: '', run: () => buildCustomNodeGroupFromGraph() },
                { id: 'act-fit', title: 'Fit Graph to Viewport', sub: 'Center and scale all nodes into view', icon: 'fit_screen', kbd: 'F', run: () => fitCanvasToView() },
                { id: 'act-zoom-100', title: 'Reset Zoom to 100%', sub: 'Restore 1:1 canvas scale', icon: 'zoom_in_map', kbd: '0', run: () => resetCanvasView() },
                { id: 'act-layout', title: 'Auto Layout Graph', sub: 'Arrange nodes cleanly by pipeline depth', icon: 'grid_view', kbd: '', run: () => autoLayoutNodes() },
                { id: 'act-mode-1', title: 'Preview Mode: Split Compare', sub: 'Draggable Before / After divider', icon: 'compare', kbd: '1', run: () => setPreviewViewMode('split') },
                { id: 'act-mode-2', title: 'Preview Mode: After Only', sub: 'Full processed output view', icon: 'image', kbd: '2', run: () => setPreviewViewMode('after') },
                { id: 'act-mode-3', title: 'Preview Mode: Before Only', sub: 'Original source asset view', icon: 'history', kbd: '3', run: () => setPreviewViewMode('before') },
                { id: 'act-badges', title: 'Toggle Shortcut Hints on Toolbar', sub: 'Show or hide compact keycap badges', icon: 'keyboard_alt', kbd: '', run: () => toggleShortcutBadges() },
                { id: 'act-theme', title: 'Toggle Dark / Light Theme', sub: 'Switch obsidian or daylight surface', icon: 'contrast', kbd: '', run: () => document.getElementById('theme-toggle')?.click() },
                { id: 'act-samples', title: 'Load Demo Sample Assets', sub: 'Populate 3 sample studio images', icon: 'photo_library', kbd: '', run: () => loadDemoSampleAssets() },
                { id: 'act-export-json', title: 'Export Workflow JSON', sub: 'Download workflow, presets & groups as JSON', icon: 'download', kbd: '', run: () => exportWorkflowJSON() },
                { id: 'act-import-json', title: 'Import Workflow JSON', sub: 'Load workflow JSON from disk', icon: 'upload_file', kbd: '', run: () => triggerWorkflowJSONImport() }
            ];

            ONE_CLICK_RECIPES.forEach((r) => {
                actions.push({
                    id: `rec-${r.id}`,
                    title: `Recipe: ${r.title}`,
                    sub: r.sub,
                    icon: 'auto_fix_high',
                    kbd: '',
                    run: () => applyOneClickRecipe(r.id)
                });
            });

            Object.values(BUILTIN_FIELD_PRESETS).forEach((p) => {
                actions.push({
                    id: `pre-${p.id}`,
                    title: `Workspace: ${p.name}`,
                    sub: 'Switch panel visibility preset',
                    icon: 'view_quilt',
                    kbd: '',
                    run: () => applyWorkspacePresetById(p.id)
                });
            });

            Object.entries(nodeRegistry).forEach(([name, def]) => {
                actions.push({
                    id: `node-${name}`,
                    title: `Add Node: ${name}`,
                    sub: `${def.category} block`,
                    icon: def.icon,
                    kbd: '',
                    run: () => createNodeFromRegistry(name)
                });
            });

            return actions;
        }

        function openStudioModal(tab = 'palette') {
            closeQuickNodeMenu();
            closeAIStudioModal();
            closeLoginModal();
            const backdrop = document.getElementById('studio-modal-backdrop');
            if (!backdrop) return;
            backdrop.classList.add('open');
            switchStudioModalTab(tab);
        }

        function closeStudioModal() {
            const backdrop = document.getElementById('studio-modal-backdrop');
            if (backdrop) backdrop.classList.remove('open');
        }

        function handleBackdropClick(e) {
            if (e.target && e.target.id === 'studio-modal-backdrop') {
                closeStudioModal();
            }
        }

        function switchStudioModalTab(tab) {
            activeModalTab = tab === 'shortcuts' ? 'shortcuts' : 'palette';
            document.getElementById('modal-tab-palette')?.classList.toggle('active', activeModalTab === 'palette');
            document.getElementById('modal-tab-shortcuts')?.classList.toggle('active', activeModalTab === 'shortcuts');

            const searchWrap = document.getElementById('modal-search-wrap');
            const titleEl = document.getElementById('studio-modal-title');
            const inputEl = document.getElementById('command-palette-input');

            if (activeModalTab === 'palette') {
                if (titleEl) titleEl.textContent = 'Studio Command Palette';
                if (searchWrap) searchWrap.style.display = 'block';
                paletteSelectedIndex = 0;
                if (inputEl) {
                    inputEl.value = '';
                    renderCommandPaletteList();
                    setTimeout(() => inputEl.focus(), 10);
                }
            } else {
                if (titleEl) titleEl.textContent = 'Keyboard Shortcuts Reference';
                if (searchWrap) searchWrap.style.display = 'none';
                renderShortcutsReferenceBody();
            }
        }

        function getFilteredPaletteActions() {
            const q = (document.getElementById('command-palette-input')?.value || '').trim().toLowerCase();
            const all = buildCommandPaletteActions();
            if (!q) return all;
            return all.filter((a) =>
                a.title.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q)
            );
        }

        function renderCommandPaletteList() {
            const body = document.getElementById('studio-modal-body');
            if (!body) return;
            const list = getFilteredPaletteActions();
            if (!list.length) {
                body.innerHTML = `<div style="padding:0.8rem; font-size:0.72rem; color:var(--text-deep-muted); text-align:center;">No matching command.</div>`;
                return;
            }
            if (paletteSelectedIndex >= list.length) paletteSelectedIndex = 0;

            body.innerHTML = list.map((item, idx) => `
                <button type="button" class="cmd-item-row ${idx === paletteSelectedIndex ? 'active' : ''}" onclick="executePaletteActionByIndex(${idx})">
                    <div>
                        <div class="cmd-item-title">
                            <span class="material-symbols-outlined" style="font-size:16px; color:var(--accent);">${item.icon}</span>
                            <span>${escapeHtml(item.title)}</span>
                        </div>
                        <div class="cmd-item-sub">${escapeHtml(item.sub)}</div>
                    </div>
                    ${item.kbd ? `<kbd class="keycap">${escapeHtml(item.kbd)}</kbd>` : ''}
                </button>
            `).join('');
        }

        function executePaletteActionByIndex(idx) {
            const list = getFilteredPaletteActions();
            const act = list[idx];
            closeStudioModal();
            if (act && typeof act.run === 'function') {
                act.run();
            }
        }

        function handleCommandPaletteKeydown(e) {
            const list = getFilteredPaletteActions();
            if (e.key === 'Escape') {
                e.preventDefault();
                closeStudioModal();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (list.length) {
                    paletteSelectedIndex = (paletteSelectedIndex + 1) % list.length;
                    renderCommandPaletteList();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (list.length) {
                    paletteSelectedIndex = (paletteSelectedIndex - 1 + list.length) % list.length;
                    renderCommandPaletteList();
                }
            } else if (e.key === 'Enter') {
                e.preventDefault();
                executePaletteActionByIndex(paletteSelectedIndex);
            }
        }

        function renderShortcutsReferenceBody() {
            const body = document.getElementById('studio-modal-body');
            if (!body) return;
            body.innerHTML = `
                <div style="font-size:0.65rem; color:var(--text-deep-muted); margin-bottom:0.25rem;">
                    Shortcuts automatically pause when typing inside text fields, inputs, or dropdowns (except <kbd class="keycap">Esc</kbd>).
                </div>
                <div class="shortcut-grid-table">
                    ${KEYBOARD_SHORTCUT_REFERENCE.map((s) => `
                        <div class="shortcut-entry-card">
                            <span style="color:var(--text-sub); font-weight:600;">${escapeHtml(s.desc)}</span>
                            <span style="display:inline-flex; gap:3px; flex-shrink:0;">
                                ${s.keys.map((k) => `<kbd class="keycap">${escapeHtml(k)}</kbd>`).join('')}
                            </span>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        /* =====================================================================
           9. PAN, ZOOM (SPACE / H / MID-DRAG), TYPED WIRES & MINIMAP
           ===================================================================== */
        let panX = 16, panY = 42, scale = 0.88;
        let isPanning = false, startPanX = 0, startPanY = 0;
        let isSpacePanHeld = false;
        let isHPanHeld = false;

        let isConnecting = false;
        let dragWireMeta = null;
        let hoveredSnapPort = null;

        function updateCanvasPanCursorMode() {
            const canvasEl = document.getElementById('canvas');
            if (!canvasEl) return;
            canvasEl.classList.toggle('pan-mode', Boolean(isPanning || isSpacePanHeld || isHPanHeld));
        }

        function startCanvasPan(e) {
            if (!e) return;
            if (e.button === 2) return;
            const isMiddleClick = e.button === 1;
            const isCanvasTarget = e.target.id === 'canvas' || e.target.id === 'canvas-content-wrapper' || e.target.tagName === 'svg';
            const allowPan = isMiddleClick || isSpacePanHeld || isHPanHeld || isCanvasTarget;
            if (!allowPan) return;

            if (isMiddleClick) e.preventDefault();
            isPanning = true;
            startPanX = e.clientX - panX;
            startPanY = e.clientY - panY;
            updateCanvasPanCursorMode();

            if (!isMiddleClick && !isSpacePanHeld && !isHPanHeld && isCanvasTarget) {
                selectedWireId = null;
                selectedFrameId = null;
                deselectAllNodes();
                renderGroupFramesDOM();
                redrawLines();
            }
        }

        let touchPanActive = false;
        let touchLastX = 0;
        let touchLastY = 0;
        let touchPinchStartDist = 0;
        let touchPinchStartScale = 1;

        function startCanvasTouch(e) {
            if (!e || !e.touches) return;
            if (e.touches.length === 1) {
                const t = e.touches[0];
                const isCanvasTarget = e.target.id === 'canvas' || e.target.id === 'canvas-content-wrapper' || e.target.tagName === 'svg';
                if (!isCanvasTarget) return;
                touchPanActive = true;
                touchLastX = t.clientX;
                touchLastY = t.clientY;
            } else if (e.touches.length === 2) {
                touchPanActive = false;
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                touchPinchStartDist = Math.hypot(dx, dy);
                touchPinchStartScale = scale;
            }
        }

        window.addEventListener('touchmove', (e) => {
            if (!e.touches) return;
            if (e.touches.length === 1 && touchPanActive) {
                const t = e.touches[0];
                panX += t.clientX - touchLastX;
                panY += t.clientY - touchLastY;
                touchLastX = t.clientX;
                touchLastY = t.clientY;
                updateCanvasTransform();
                redrawLines();
                drawMinimap();
            } else if (e.touches.length === 2 && touchPinchStartDist > 0) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                const ratio = dist / touchPinchStartDist;
                scale = Math.max(0.4, Math.min(1.75, +(touchPinchStartScale * ratio).toFixed(2)));
                updateCanvasTransform();
                redrawLines();
                drawMinimap();
            }
        }, { passive: true });

        window.addEventListener('touchend', () => {
            touchPanActive = false;
            touchPinchStartDist = 0;
        });

        window.addEventListener('mousemove', (e) => {
            if (isPanning) {
                panX = e.clientX - startPanX;
                panY = e.clientY - startPanY;
                updateCanvasTransform();
                redrawLines();
                drawMinimap();
            }
            if (isConnecting) onWireDragMove(e);
        });

        window.addEventListener('mouseup', (e) => {
            if (isPanning) {
                isPanning = false;
                updateCanvasPanCursorMode();
            }
            if (isConnecting) finishWireDrag(e);
        });

        function handleCanvasZoom(e) {
            if (!e) return;
            e.preventDefault();
            adjustCanvasZoom(e.deltaY < 0 ? 0.08 : -0.08);
        }

        function adjustCanvasZoom(delta) {
            scale = Math.max(0.4, Math.min(1.75, +(scale + delta).toFixed(2)));
            updateCanvasTransform();
            redrawLines();
            drawMinimap();
        }

        function resetCanvasView() {
            panX = 16;
            panY = 42;
            scale = 1.0;
            updateCanvasTransform();
            redrawLines();
            drawMinimap();
        }

        function fitCanvasToView() {
            const canvasEl = document.getElementById('canvas');
            const ids = Object.keys(nodesData);
            if (!canvasEl || !ids.length) return;

            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            ids.forEach((id) => {
                const pos = nodePositions[id] || { left: 40, top: 80 };
                const el = document.getElementById(id);
                const w = el ? el.offsetWidth : 244;
                const h = el ? el.offsetHeight : 140;
                minX = Math.min(minX, pos.left);
                minY = Math.min(minY, pos.top);
                maxX = Math.max(maxX, pos.left + w);
                maxY = Math.max(maxY, pos.top + h);
            });

            const rect = canvasEl.getBoundingClientRect();
            const pad = 50;
            const spanW = Math.max(240, maxX - minX);
            const spanH = Math.max(160, maxY - minY);
            const fitScale = Math.max(0.45, Math.min(1.2, Math.min((rect.width - pad * 2) / spanW, (rect.height - pad * 2) / spanH)));

            scale = +fitScale.toFixed(2);
            panX = Math.round((rect.width - spanW * scale) / 2 - minX * scale);
            panY = Math.round((rect.height - spanH * scale) / 2 - minY * scale + 10);

            updateCanvasTransform();
            redrawLines();
            drawMinimap();
        }

        function updateCanvasTransform() {
            const wrapper = document.getElementById('canvas-content-wrapper');
            if (wrapper) wrapper.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
            const lbl = document.getElementById('canvas-zoom-label');
            if (lbl) lbl.textContent = `${Math.round(scale * 100)}%`;
        }

        function getPortCanvasCenter(nodeId, direction, portId) {
            const card = document.getElementById(nodeId);
            const canvasEl = document.getElementById('canvas');
            if (!card || !canvasEl) return { x: 0, y: 0 };

            const selector = portId
                ? `.typed-port[data-dir="${direction}"][data-portid="${portId}"]`
                : (direction === 'input' ? '.typed-port[data-dir="input"]' : '.typed-port[data-dir="output"]');
            const portEl = card.querySelector(selector) || card.querySelector(direction === 'input' ? '.typed-port[data-dir="input"]' : '.typed-port[data-dir="output"]');
            if (!portEl) return { x: 0, y: 0 };

            const pRect = portEl.getBoundingClientRect();
            const cRect = canvasEl.getBoundingClientRect();
            return {
                x: (pRect.left + pRect.width / 2 - cRect.left - panX) / scale,
                y: (pRect.top + pRect.height / 2 - cRect.top - panY) / scale
            };
        }

        function beginPortWireDrag(event, nodeId, portId, portType) {
            if (!event) return;
            event.stopPropagation();

            const existingIn = connections.find((c) => c.to === nodeId && (c.toPort || 'in') === (portId || 'in'));
            const center = getPortCanvasCenter(nodeId, 'output', portId);

            isConnecting = true;
            dragWireMeta = {
                fromNode: nodeId,
                fromPort: portId || 'out',
                fromType: portType || 'image',
                startX: center.x,
                startY: center.y,
                detachWireId: existingIn ? existingIn.id : null
            };
        }

        function onWireDragMove(e) {
            if (!isConnecting || !dragWireMeta) return;
            const canvasEl = document.getElementById('canvas');
            const tempPath = document.getElementById('temp-connection-path');
            if (!canvasEl || !tempPath) return;

            const cRect = canvasEl.getBoundingClientRect();
            let endX = (e.clientX - cRect.left - panX) / scale;
            let endY = (e.clientY - cRect.top - panY) / scale;

            let bestSnap = null;
            let bestDist = 26;

            document.querySelectorAll('.typed-port[data-dir="input"]').forEach((pEl) => {
                pEl.classList.remove('snap-target');
                const pNode = pEl.getAttribute('data-nodeid');
                const pPort = pEl.getAttribute('data-portid') || 'in';
                const pType = pEl.getAttribute('data-porttype') || 'image';
                if (!pNode || pNode === dragWireMeta.fromNode) return;
                if (!isPortTypeCompatible(dragWireMeta.fromType, pType)) return;

                const pRect = pEl.getBoundingClientRect();
                const px = (pRect.left + pRect.width / 2 - cRect.left - panX) / scale;
                const py = (pRect.top + pRect.height / 2 - cRect.top - panY) / scale;
                const dist = Math.hypot(endX - px, endY - py);
                if (dist < bestDist) {
                    bestDist = dist;
                    bestSnap = { nodeId: pNode, portId: pPort, portType: pType, x: px, y: py, el: pEl };
                }
            });

            if (bestSnap) {
                bestSnap.el.classList.add('snap-target');
                hoveredSnapPort = bestSnap;
                endX = bestSnap.x;
                endY = bestSnap.y;
            } else {
                hoveredSnapPort = null;
            }

            const spec = PORT_TYPES[dragWireMeta.fromType] || PORT_TYPES.image;
            tempPath.setAttribute('stroke', spec.fallbackHex);
            const dx = Math.abs(endX - dragWireMeta.startX) * 0.5;
            tempPath.setAttribute(
                'd',
                `M ${dragWireMeta.startX} ${dragWireMeta.startY} C ${dragWireMeta.startX + dx} ${dragWireMeta.startY}, ${endX - dx} ${endY}, ${endX} ${endY}`
            );
        }

        function finishWireDrag(e) {
            document.querySelectorAll('.typed-port.snap-target').forEach((el) => el.classList.remove('snap-target'));
            const tempPath = document.getElementById('temp-connection-path');
            if (tempPath) tempPath.setAttribute('d', '');

            if (!isConnecting || !dragWireMeta) {
                isConnecting = false;
                dragWireMeta = null;
                hoveredSnapPort = null;
                return;
            }

            let target = hoveredSnapPort;
            if (!target && e?.target?.classList?.contains('typed-port') && e.target.getAttribute('data-dir') === 'input') {
                const tNode = e.target.getAttribute('data-nodeid');
                const tPort = e.target.getAttribute('data-portid') || 'in';
                const tType = e.target.getAttribute('data-porttype') || 'image';
                if (tNode && tNode !== dragWireMeta.fromNode && isPortTypeCompatible(dragWireMeta.fromType, tType)) {
                    target = { nodeId: tNode, portId: tPort, portType: tType };
                }
            }

            let mutated = false;
            if (dragWireMeta.detachWireId) {
                connections = connections.filter((c) => c.id !== dragWireMeta.detachWireId);
                mutated = true;
            }

            if (target) {
                const dup = connections.some(
                    (c) => c.from === dragWireMeta.fromNode &&
                        (c.fromPort || 'out') === dragWireMeta.fromPort &&
                        c.to === target.nodeId &&
                        (c.toPort || 'in') === target.portId
                );
                if (!dup) {
                    connections.push({
                        id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        from: dragWireMeta.fromNode,
                        fromPort: dragWireMeta.fromPort,
                        to: target.nodeId,
                        toPort: target.portId,
                        wireType: dragWireMeta.fromType
                    });
                    mutated = true;
                }
            }

            isConnecting = false;
            dragWireMeta = null;
            hoveredSnapPort = null;

            if (mutated) {
                pushHistorySnapshot();
                redrawLines();
                drawMinimap();
                scheduleLivePreview();
            }
        }

        function handleWireClick(wireId, event) {
            if (event) event.stopPropagation();
            selectedWireId = selectedWireId === wireId ? null : wireId;
            selectedFrameId = null;
            deselectAllNodes();
            renderGroupFramesDOM();
            redrawLines();
        }

        function redrawLines() {
            const svg = document.getElementById('connection-svg');
            if (!svg) return;
            const tempPathEl = document.getElementById('temp-connection-path');
            svg.innerHTML = '';
            if (tempPathEl) svg.appendChild(tempPathEl);

            connections.forEach((conn) => {
                if (!nodesData[conn.from] || !nodesData[conn.to]) return;
                const fromDef = nodeRegistry[nodesData[conn.from].type];
                const portObj = fromDef?.outputs?.find((o) => o.id === (conn.fromPort || 'out')) || fromDef?.outputs?.[0];
                const wType = conn.wireType || portObj?.type || 'image';
                const strokeColor = (PORT_TYPES[wType] || PORT_TYPES.image).fallbackHex;

                const start = getPortCanvasCenter(conn.from, 'output', conn.fromPort || 'out');
                const end = getPortCanvasCenter(conn.to, 'input', conn.toPort || 'in');

                const dx = Math.max(45, Math.abs(end.x - start.x) * 0.5);
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`);
                path.setAttribute('stroke', strokeColor);
                path.setAttribute('class', `connection-line ${selectedWireId === conn.id ? 'selected-wire' : ''}`);
                path.setAttribute('onclick', `handleWireClick('${escapeAttr(conn.id)}', event)`);
                const titleEl = document.createElementNS('http://www.w3.org/2000/svg', 'title');
                titleEl.textContent = `${conn.from} [${conn.fromPort || 'out'}] → ${conn.to} [${conn.toPort || 'in'}]`;
                path.appendChild(titleEl);
                svg.appendChild(path);
            });
        }

        function drawMinimap() {
            const mmCanvas = document.getElementById('minimap-canvas');
            const canvasEl = document.getElementById('canvas');
            if (!mmCanvas || !canvasEl) return;
            const ctx = mmCanvas.getContext('2d');
            if (!ctx) return;

            const w = mmCanvas.width;
            const h = mmCanvas.height;
            ctx.clearRect(0, 0, w, h);

            const isLight = document.documentElement.classList.contains('light-theme');
            ctx.fillStyle = isLight ? 'rgba(248,250,252,0.92)' : 'rgba(10,10,10,0.92)';
            ctx.fillRect(0, 0, w, h);

            const worldW = 1600, worldH = 900;
            const sx = w / worldW, sy = h / worldH;

            groupFrames.forEach((fr) => {
                ctx.strokeStyle = 'rgba(238, 28, 75, 0.35)';
                ctx.lineWidth = 1;
                ctx.strokeRect(fr.left * sx, fr.top * sy, fr.width * sx, fr.height * sy);
            });

            connections.forEach((c) => {
                const p1 = nodePositions[c.from];
                const p2 = nodePositions[c.to];
                if (!p1 || !p2) return;
                ctx.strokeStyle = 'rgba(238, 28, 75, 0.6)';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo((p1.left + 230) * sx, (p1.top + 45) * sy);
                ctx.lineTo(p2.left * sx, (p2.top + 45) * sy);
                ctx.stroke();
            });

            Object.keys(nodesData).forEach((id) => {
                const pos = nodePositions[id] || { left: 40, top: 80 };
                ctx.fillStyle = id === selectedNodeId ? '#EE1C4B' : (isLight ? '#475569' : '#94a3b8');
                ctx.fillRect(pos.left * sx, pos.top * sy, Math.max(8, 244 * sx), Math.max(5, 86 * sy));
            });

            const cRect = canvasEl.getBoundingClientRect();
            const vx = (-panX / scale) * sx;
            const vy = (-panY / scale) * sy;
            const vw = (cRect.width / scale) * sx;
            const vh = (cRect.height / scale) * sy;
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(vx, vy, vw, vh);
        }

        function handleMinimapClick(e) {
            const mmBox = document.getElementById('minimap-box');
            const canvasEl = document.getElementById('canvas');
            if (!mmBox || !canvasEl) return;
            const rect = mmBox.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / rect.width;
            const ny = (e.clientY - rect.top) / rect.height;
            const cRect = canvasEl.getBoundingClientRect();
            panX = Math.round(cRect.width / 2 - nx * 1600 * scale);
            panY = Math.round(cRect.height / 2 - ny * 900 * scale);
            updateCanvasTransform();
            redrawLines();
            drawMinimap();
        }

        /* =====================================================================
           10. GROUP FRAMES / STICKY NOTES
           ===================================================================== */
        function createGroupFrame() {
            pushHistorySnapshot();
            const idx = groupFrames.length + 1;
            const newFrame = {
                id: `frame-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                title: `Stage Group #${idx}`,
                note: 'Drag header to move · Drag corner to resize',
                left: 110 + ((idx * 28) % 240),
                top: 105 + ((idx * 24) % 160),
                width: 450,
                height: 205
            };
            groupFrames.push(newFrame);
            selectedFrameId = newFrame.id;
            renderGroupFramesDOM();
            drawMinimap();
            logMessage(`> [FRAME] Added "${newFrame.title}".`);
        }

        function deleteGroupFrame(frameId, event) {
            if (event) event.stopPropagation();
            const idx = groupFrames.findIndex((f) => f.id === frameId);
            if (idx === -1) return;
            pushHistorySnapshot();
            groupFrames.splice(idx, 1);
            if (selectedFrameId === frameId) selectedFrameId = null;
            renderGroupFramesDOM();
            drawMinimap();
        }

        function updateGroupFrameTitle(frameId, titleVal) {
            const fr = groupFrames.find((f) => f.id === frameId);
            if (fr) fr.title = titleVal;
        }

        function renderGroupFramesDOM() {
            const wrapper = document.getElementById('canvas-content-wrapper');
            if (!wrapper) return;
            wrapper.querySelectorAll('.group-frame-card').forEach((el) => el.remove());

            groupFrames.forEach((fr) => {
                const div = document.createElement('div');
                div.className = `group-frame-card ${selectedFrameId === fr.id ? 'selected' : ''}`;
                div.id = fr.id;
                div.style.left = `${fr.left}px`;
                div.style.top = `${fr.top}px`;
                div.style.width = `${fr.width}px`;
                div.style.height = `${fr.height}px`;
                div.setAttribute('onmousedown', `selectGroupFrame('${escapeAttr(fr.id)}', event)`);

                div.innerHTML = `
                    <div class="group-frame-header" onmousedown="startGroupFrameDrag('${escapeAttr(fr.id)}', event)">
                        <input type="text" class="group-frame-title-input" value="${escapeAttr(fr.title)}" oninput="updateGroupFrameTitle('${escapeAttr(fr.id)}', this.value)" onmousedown="event.stopPropagation()">
                        <span class="material-symbols-outlined" style="font-size:14px; cursor:pointer; color:var(--text-deep-muted);" onclick="deleteGroupFrame('${escapeAttr(fr.id)}', event)" data-hint="Remove Frame">close</span>
                    </div>
                    <div class="group-frame-note">${escapeHtml(fr.note || '')}</div>
                    <div class="group-frame-resize" onmousedown="startGroupFrameResize('${escapeAttr(fr.id)}', event)" data-hint="Resize Frame">↘</div>
                `;
                wrapper.insertBefore(div, wrapper.firstChild);
            });
        }

        function selectGroupFrame(frameId, event) {
            if (event) event.stopPropagation();
            selectedFrameId = frameId;
            selectedWireId = null;
            deselectAllNodes();
            renderGroupFramesDOM();
        }

        let frameAction = null;

        function startGroupFrameDrag(frameId, e) {
            const fr = groupFrames.find((f) => f.id === frameId);
            const canvasEl = document.getElementById('canvas');
            if (!fr || !canvasEl) return;
            e.stopPropagation();
            selectGroupFrame(frameId);

            const cRect = canvasEl.getBoundingClientRect();
            frameAction = {
                mode: 'move',
                frameId,
                offsetX: (e.clientX - cRect.left - panX) / scale - fr.left,
                offsetY: (e.clientY - cRect.top - panY) / scale - fr.top,
                moved: false
            };
            document.addEventListener('mousemove', onGroupFrameMouseMove);
            document.addEventListener('mouseup', stopGroupFrameAction);
        }

        function startGroupFrameResize(frameId, e) {
            const fr = groupFrames.find((f) => f.id === frameId);
            const canvasEl = document.getElementById('canvas');
            if (!fr || !canvasEl) return;
            e.stopPropagation();
            selectGroupFrame(frameId);

            const cRect = canvasEl.getBoundingClientRect();
            frameAction = {
                mode: 'resize',
                frameId,
                startMouseX: (e.clientX - cRect.left - panX) / scale,
                startMouseY: (e.clientY - cRect.top - panY) / scale,
                startW: fr.width,
                startH: fr.height,
                moved: false
            };
            document.addEventListener('mousemove', onGroupFrameMouseMove);
            document.addEventListener('mouseup', stopGroupFrameAction);
        }

        function onGroupFrameMouseMove(e) {
            if (!frameAction) return;
            const fr = groupFrames.find((f) => f.id === frameAction.frameId);
            const canvasEl = document.getElementById('canvas');
            const el = document.getElementById(frameAction.frameId);
            if (!fr || !canvasEl || !el) return;

            frameAction.moved = true;
            const cRect = canvasEl.getBoundingClientRect();
            const mx = (e.clientX - cRect.left - panX) / scale;
            const my = (e.clientY - cRect.top - panY) / scale;

            if (frameAction.mode === 'move') {
                fr.left = Math.round(mx - frameAction.offsetX);
                fr.top = Math.round(my - frameAction.offsetY);
                el.style.left = `${fr.left}px`;
                el.style.top = `${fr.top}px`;
            } else {
                fr.width = Math.max(190, Math.round(frameAction.startW + (mx - frameAction.startMouseX)));
                fr.height = Math.max(120, Math.round(frameAction.startH + (my - frameAction.startMouseY)));
                el.style.width = `${fr.width}px`;
                el.style.height = `${fr.height}px`;
            }
            drawMinimap();
        }

        function stopGroupFrameAction() {
            if (frameAction && frameAction.moved) pushHistorySnapshot();
            frameAction = null;
            document.removeEventListener('mousemove', onGroupFrameMouseMove);
            document.removeEventListener('mouseup', stopGroupFrameAction);
        }

        /* =====================================================================
           11. NODE CARD RENDERING, PIN PREVIEW, MUTE BYPASS & ERROR BADGES
           ===================================================================== */
        function getNodeStatusInfo(nodeId) {
            if (isNodeMuted(nodeId)) {
                return { state: 'muted', ms: null, error: '' };
            }
            return nodeStatusMap[nodeId] || { state: 'ready', ms: null, error: '' };
        }

        function setNodeExecutionStatus(nodeId, state, ms = null, errorMsg = '') {
            nodeStatusMap[nodeId] = { state, ms, error: errorMsg || '' };
            const card = document.getElementById(nodeId);
            if (!card) return;
            const effectiveState = isNodeMuted(nodeId) && state !== 'running' ? 'muted' : state;
            card.classList.remove('status-ready', 'status-running', 'status-done', 'status-error', 'status-muted');
            card.classList.add(`status-${effectiveState}`);

            const badge = card.querySelector('.status-badge');
            if (badge) {
                badge.className = `status-badge ${effectiveState}`;
                badge.textContent = effectiveState;
            }
            const timingEl = card.querySelector('.node-timing-pill');
            if (timingEl && ms !== null && ms !== undefined) {
                timingEl.textContent = `${Math.round(ms)}ms`;
            }

            const bodyEl = document.getElementById(`body-${nodeId}`);
            if (bodyEl) {
                const existingErr = bodyEl.querySelector('.node-error-banner');
                if (existingErr) existingErr.remove();
                if (state === 'error' && errorMsg) {
                    const errDiv = document.createElement('div');
                    errDiv.className = 'node-error-banner';
                    errDiv.textContent = errorMsg;
                    bodyEl.appendChild(errDiv);
                }
            }
        }

        function togglePinPreviewNode(nodeId, event) {
            if (event) event.stopPropagation();
            if (!nodesData[nodeId]) return;
            pinnedPreviewNodeId = pinnedPreviewNodeId === nodeId ? null : nodeId;
            refreshAllNodeCards();
            updatePinPreviewUI();
            scheduleLivePreview();
            logMessage(pinnedPreviewNodeId ? `> [PIN] Preview pinned to ${nodeId} (${nodesData[nodeId].type}).` : '> [PIN] Preview unpinned.');
        }

        function toggleMuteNodeById(nodeId, event) {
            if (event) event.stopPropagation();
            if (!nodesData[nodeId]) return;
            pushHistorySnapshot();
            nodesData[nodeId].config.muted = !Boolean(nodesData[nodeId].config.muted);
            refreshNodeCard(nodeId);
            scheduleLivePreview();
            logMessage(`> [MUTE] ${nodesData[nodeId].config.muted ? 'Muted' : 'Unmuted'} ${nodesData[nodeId].type} (${nodeId}).`);
        }

        function clearPinnedPreviewNode() {
            pinnedPreviewNodeId = null;
            refreshAllNodeCards();
            updatePinPreviewUI();
            scheduleLivePreview();
        }

        function updatePinPreviewUI() {
            const ind = document.getElementById('pinned-node-indicator');
            const btn = document.getElementById('btn-clear-pin');
            const isPinned = Boolean(pinnedPreviewNodeId && nodesData[pinnedPreviewNodeId]);
            if (ind) {
                ind.style.display = isPinned ? 'inline' : 'none';
                if (isPinned) ind.textContent = `[PINNED: ${nodesData[pinnedPreviewNodeId].type}]`;
            }
            if (btn) btn.style.display = isPinned ? 'inline-flex' : 'none';
        }

        function buildNodeCardInnerHTML(nodeId, data) {
            const def = nodeRegistry[data.type];
            const st = getNodeStatusInfo(nodeId);
            const isPinned = pinnedPreviewNodeId === nodeId;
            const muted = isNodeMuted(nodeId);
            const maxPorts = Math.max(def.inputs.length, def.outputs.length, 1);

            let portRowsHtml = '';
            for (let i = 0; i < maxPorts; i++) {
                const inp = def.inputs[i];
                const out = def.outputs[i];

                let leftHtml = '<span></span>';
                if (inp) {
                    leftHtml = `<div class="port-slot">
                        <div class="typed-port port-${inp.type} type-${inp.type}" data-dir="input" data-nodeid="${escapeAttr(nodeId)}" data-portid="${escapeAttr(inp.id)}" data-porttype="${escapeAttr(inp.type)}" data-hint="Input: ${escapeAttr(inp.label)} (${inp.type})"></div>
                        <span>${escapeHtml(inp.label)}</span>
                    </div>`;
                }

                let rightHtml = '<span></span>';
                if (out) {
                    rightHtml = `<div class="port-slot out">
                        <span>${escapeHtml(out.label)}</span>
                        <div class="typed-port port-${out.type} type-${out.type}" data-dir="output" data-nodeid="${escapeAttr(nodeId)}" data-portid="${escapeAttr(out.id)}" data-porttype="${escapeAttr(out.type)}" onmousedown="beginPortWireDrag(event, '${escapeAttr(nodeId)}', '${escapeAttr(out.id)}', '${escapeAttr(out.type)}')" data-hint="Output: ${escapeAttr(out.label)} (${out.type}) — drag to connect"></div>
                    </div>`;
                }

                portRowsHtml += `<div class="port-row">${leftHtml}${rightHtml}</div>`;
            }

            const inlineHtml = def.renderInline ? `<div class="node-inline-controls" onmousedown="event.stopPropagation()">${def.renderInline(nodeId, data.config)}</div>` : '';
            const errHtml = st.state === 'error' && st.error ? `<div class="node-error-banner">${escapeHtml(st.error)}</div>` : '';
            const timingText = st.ms !== null && st.ms !== undefined ? `${Math.round(st.ms)}ms` : '';

            return `
                <div class="node-card-header" onmousedown="startNodeDrag('${escapeAttr(nodeId)}', event)" ontouchstart="startNodeTouchDrag('${escapeAttr(nodeId)}', event)" data-hint="${escapeAttr(data.type)} node header: Drag to move on canvas.">
                    <span class="node-card-title">
                        <span class="material-symbols-outlined" style="font-size: 15px; color: var(--accent);">${def.icon}</span>
                        <span>${escapeHtml(data.type)}</span>
                    </span>
                    <div class="node-header-meta">
                        <button class="pin-preview-btn ${muted ? 'muted-active' : ''}" onclick="toggleMuteNodeById('${escapeAttr(nodeId)}', event)" data-hint="Mute / bypass this node so assets pass through unchanged (Shortcut: M)."><span class="material-symbols-outlined">${muted ? 'volume_off' : 'volume_up'}</span></button>
                        <button class="pin-preview-btn ${isPinned ? 'active' : ''}" onclick="togglePinPreviewNode('${escapeAttr(nodeId)}', event)" data-hint="Pin live preview to this node's output so you can inspect intermediate steps (Shortcut: P)."><span class="material-symbols-outlined">push_pin</span></button>
                        <span class="node-timing-pill" data-hint="Last execution duration in milliseconds.">${escapeHtml(timingText)}</span>
                        <span class="status-badge ${st.state}" data-hint="Node status: ready, running, done, muted, or error.">${st.state}</span>
                        <span class="material-symbols-outlined" style="font-size: 14px; cursor: pointer; color: var(--text-deep-muted);" onclick="removeNode('${escapeAttr(nodeId)}', event)" data-hint="Delete this node from the workflow.">close</span>
                    </div>
                </div>
                <div class="node-card-body" id="body-${escapeAttr(nodeId)}" data-hint="Connect compatible input/output ports or adjust quick inline parameters.">
                    ${portRowsHtml}
                    ${inlineHtml}
                    ${errHtml}
                </div>
            `;
        }

        function refreshNodeCard(nodeId) {
            const data = nodesData[nodeId];
            const card = document.getElementById(nodeId);
            if (!data || !card || !nodeRegistry[data.type]) return;
            card.innerHTML = buildNodeCardInnerHTML(nodeId, data);
            card.classList.toggle('selected', selectedNodeId === nodeId);
            card.classList.toggle('pinned-preview', pinnedPreviewNodeId === nodeId);
            card.classList.toggle('muted-bypass', isNodeMuted(nodeId));
            redrawLines();
        }

        function refreshAllNodeCards() {
            Object.keys(nodesData).forEach(refreshNodeCard);
            drawMinimap();
        }

        function renderInitialNodesOnCanvas() {
            const wrapper = document.getElementById('canvas-content-wrapper');
            if (!wrapper) return;
            const svgEl = document.getElementById('connection-svg');
            wrapper.querySelectorAll('.node-card, .group-frame-card').forEach((el) => el.remove());
            if (!svgEl) {
                const newSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                newSvg.id = 'connection-svg';
                newSvg.innerHTML = `<path id="temp-connection-path" d="" stroke="var(--accent)" stroke-width="2.6" fill="none" stroke-dasharray="6,4" opacity="0.9"></path>`;
                wrapper.appendChild(newSvg);
            }

            renderGroupFramesDOM();

            Object.entries(nodesData).forEach(([nodeId, data], idx) => {
                if (!nodePositions[nodeId]) {
                    nodePositions[nodeId] = { left: 36 + (idx % 3) * 270, top: 82 + Math.floor(idx / 3) * 180 };
                }
                const pos = nodePositions[nodeId];
                const st = getNodeStatusInfo(nodeId);
                const card = document.createElement('div');
                card.className = `node-card status-${st.state} ${pinnedPreviewNodeId === nodeId ? 'pinned-preview' : ''} ${isNodeMuted(nodeId) ? 'muted-bypass' : ''}`;
                card.id = nodeId;
                card.style.left = `${pos.left}px`;
                card.style.top = `${pos.top}px`;
                card.setAttribute('onclick', `selectNode('${escapeAttr(nodeId)}', event)`);
                card.setAttribute('onmousedown', 'event.stopPropagation()');
                card.innerHTML = buildNodeCardInnerHTML(nodeId, data);
                wrapper.appendChild(card);
            });

            redrawLines();
            drawMinimap();
            if (selectedNodeId && nodesData[selectedNodeId]) {
                selectNode(selectedNodeId);
            } else {
                const firstId = Object.keys(nodesData)[0];
                if (firstId) selectNode(firstId);
            }
        }

        function createNodeFromRegistry(typeName, customPos = null) {
            const def = nodeRegistry[typeName];
            const wrapper = document.getElementById('canvas-content-wrapper');
            if (!def || !wrapper) return;

            pushHistorySnapshot();
            const nodeId = generateUniqueNodeId();
            nodesData[nodeId] = { type: typeName, config: { ...def.defaultConfig } };
            const offset = Object.keys(nodesData).length * 20;
            const left = customPos ? customPos.left : (120 + (offset % 420));
            const top = customPos ? customPos.top : (105 + (offset % 220));
            nodePositions[nodeId] = { left, top };

            const card = document.createElement('div');
            card.className = 'node-card status-ready';
            card.id = nodeId;
            card.style.left = `${left}px`;
            card.style.top = `${top}px`;
            card.setAttribute('onclick', `selectNode('${escapeAttr(nodeId)}', event)`);
            card.setAttribute('onmousedown', 'event.stopPropagation()');
            card.innerHTML = buildNodeCardInnerHTML(nodeId, nodesData[nodeId]);
            wrapper.appendChild(card);

            redrawLines();
            drawMinimap();
            selectNode(nodeId);
            scheduleLivePreview();
        }

        function removeNode(nodeId, event) {
            if (event) event.stopPropagation();
            if (!nodeId || !nodesData[nodeId]) return;

            pushHistorySnapshot();
            document.getElementById(nodeId)?.remove();
            delete nodesData[nodeId];
            delete nodePositions[nodeId];
            delete nodeStatusMap[nodeId];
            connections = connections.filter((c) => c.from !== nodeId && c.to !== nodeId);

            if (pinnedPreviewNodeId === nodeId) {
                pinnedPreviewNodeId = null;
                updatePinPreviewUI();
            }
            if (selectedNodeId === nodeId) deselectAllNodes();

            redrawLines();
            drawMinimap();
            scheduleLivePreview();
        }

        function selectNode(nodeId, event) {
            if (event) event.stopPropagation();
            if (!nodeId || !nodesData[nodeId]) return;
            selectedWireId = null;
            selectedFrameId = null;
            renderGroupFramesDOM();
            document.querySelectorAll('.node-card').forEach((el) => el.classList.remove('selected'));
            const card = document.getElementById(nodeId);
            if (card) card.classList.add('selected');
            selectedNodeId = nodeId;
            renderConfigPanel(nodeId);
            redrawLines();
            drawMinimap();
        }

        function deselectAllNodes() {
            document.querySelectorAll('.node-card').forEach((el) => el.classList.remove('selected'));
            selectedNodeId = null;
            const panel = document.getElementById('config-panel-content');
            if (panel) panel.innerHTML = 'Select a node to inspect parameters.';
            drawMinimap();
        }

        function renderConfigPanel(nodeId) {
            const panel = document.getElementById('config-panel-content');
            if (!panel) return;
            const data = nodesData[nodeId];
            if (!data || !nodeRegistry[data.type]) {
                panel.innerHTML = 'Select a node to inspect parameters.';
                return;
            }
            const def = nodeRegistry[data.type];
            panel.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem; padding-bottom:0.28rem; border-bottom:1px solid var(--border-alpha);">
                    <strong style="font-size:0.74rem; color:var(--text-main);">${escapeHtml(data.type)}</strong>
                    <span class="mono" style="font-size:0.59rem; color:var(--accent);">${escapeHtml(nodeId)}</span>
                </div>
                <label class="inline-check" style="margin-bottom:0.45rem;">
                    <input type="checkbox" ${data.config.muted ? 'checked' : ''} onchange="updateNodeConfig('${escapeAttr(nodeId)}', 'muted', this.checked); refreshNodeCard('${escapeAttr(nodeId)}');">
                    <span>Mute / Bypass Node (Shortcut: M)</span>
                </label>
                ${def.renderUI(nodeId, data.config)}
            `;
        }

        function updateWatermarkPosition(nodeId, posId) {
            updateNodeConfig(nodeId, 'position', posId);
            refreshNodeCard(nodeId);
            renderConfigPanel(nodeId);
        }

        function handleWatermarkLogoUpload(input) {
            if (!input?.files?.[0]) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                watermarkLogoBase64 = e.target?.result || null;
                if (selectedNodeId) renderConfigPanel(selectedNodeId);
                scheduleLivePreview();
                logMessage('> [WATERMARK] Uploaded custom logo.');
            };
            reader.readAsDataURL(input.files[0]);
        }

        function handleAssetUpload(nodeId, input) {
            if (!input?.files?.length) return;
            uploadedDesignFiles = Array.from(input.files);
            activePreviewIndex = 0;
            refreshAssetPills();
            refreshAllNodeCards();
            scheduleLivePreview();
            logMessage(`> [ASSETS] Loaded ${uploadedDesignFiles.length} file(s).`);
        }

        function updateNodeConfig(nodeId, key, value) {
            if (!nodesData[nodeId]) return;
            nodesData[nodeId].config[key] = value;
            scheduleLivePreview();
        }

        let draggingNodeId = null, dragOffsetX = 0, dragOffsetY = 0, dragMoved = false;

        function startNodeDrag(nodeId, e) {
            if (isSpacePanHeld || isHPanHeld || e.button === 1) return;
            const el = document.getElementById(nodeId);
            const canvasEl = document.getElementById('canvas');
            if (!el || !canvasEl) return;

            draggingNodeId = nodeId;
            dragMoved = false;
            const cRect = canvasEl.getBoundingClientRect();
            dragOffsetX = (e.clientX - cRect.left - panX) / scale - el.offsetLeft;
            dragOffsetY = (e.clientY - cRect.top - panY) / scale - el.offsetTop;

            document.addEventListener('mousemove', onNodeDrag);
            document.addEventListener('mouseup', stopNodeDrag);
            e.stopPropagation();
        }

        function startNodeTouchDrag(nodeId, e) {
            if (!e || !e.touches || e.touches.length !== 1) return;
            const el = document.getElementById(nodeId);
            const canvasEl = document.getElementById('canvas');
            if (!el || !canvasEl) return;
            const t = e.touches[0];
            draggingNodeId = nodeId;
            dragMoved = false;
            const cRect = canvasEl.getBoundingClientRect();
            dragOffsetX = (t.clientX - cRect.left - panX) / scale - el.offsetLeft;
            dragOffsetY = (t.clientY - cRect.top - panY) / scale - el.offsetTop;

            const onTouchMove = (ev) => {
                if (!draggingNodeId || !ev.touches || !ev.touches[0]) return;
                const tt = ev.touches[0];
                dragMoved = true;
                const r = canvasEl.getBoundingClientRect();
                const nx = Math.round((tt.clientX - r.left - panX) / scale - dragOffsetX);
                const ny = Math.round((tt.clientY - r.top - panY) / scale - dragOffsetY);
                el.style.left = `${nx}px`;
                el.style.top = `${ny}px`;
                nodePositions[draggingNodeId] = { left: nx, top: ny };
                redrawLines();
                drawMinimap();
            };

            const onTouchEnd = () => {
                if (draggingNodeId && dragMoved) pushHistorySnapshot();
                draggingNodeId = null;
                dragMoved = false;
                document.removeEventListener('touchmove', onTouchMove);
                document.removeEventListener('touchend', onTouchEnd);
            };

            document.addEventListener('touchmove', onTouchMove, { passive: true });
            document.addEventListener('touchend', onTouchEnd);
            e.stopPropagation();
        }

        function onNodeDrag(e) {
            if (!draggingNodeId) return;
            const el = document.getElementById(draggingNodeId);
            const canvasEl = document.getElementById('canvas');
            if (!el || !canvasEl) return;

            dragMoved = true;
            const cRect = canvasEl.getBoundingClientRect();
            const nx = Math.round((e.clientX - cRect.left - panX) / scale - dragOffsetX);
            const ny = Math.round((e.clientY - cRect.top - panY) / scale - dragOffsetY);
            el.style.left = `${nx}px`;
            el.style.top = `${ny}px`;
            nodePositions[draggingNodeId] = { left: nx, top: ny };
            redrawLines();
            drawMinimap();
        }

        function stopNodeDrag() {
            if (draggingNodeId && dragMoved) pushHistorySnapshot();
            draggingNodeId = null;
            dragMoved = false;
            document.removeEventListener('mousemove', onNodeDrag);
            document.removeEventListener('mouseup', stopNodeDrag);
        }

        function autoLayoutNodes() {
            const ids = Object.keys(nodesData);
            if (!ids.length) return;

            pushHistorySnapshot();
            const incoming = new Set(connections.map((c) => c.to));
            const roots = ids.filter((id) => !incoming.has(id));
            const depthMap = {};

            const walkDepth = (id, d) => {
                if (depthMap[id] === undefined || d > depthMap[id]) depthMap[id] = d;
                connections.filter((c) => c.from === id).forEach((c) => walkDepth(c.to, d + 1));
            };

            (roots.length ? roots : [ids[0]]).forEach((r) => walkDepth(r, 0));
            ids.forEach((id) => { if (depthMap[id] === undefined) depthMap[id] = 0; });

            const colsMap = {};
            ids.forEach((id) => {
                const d = depthMap[id];
                if (!colsMap[d]) colsMap[d] = [];
                colsMap[d].push(id);
            });

            Object.entries(colsMap).forEach(([colStr, colIds]) => {
                const col = parseInt(colStr, 10) || 0;
                colIds.forEach((id, rowIdx) => {
                    const left = 36 + col * 272;
                    const top = 70 + rowIdx * 180;
                    nodePositions[id] = { left, top };
                    const el = document.getElementById(id);
                    if (el) {
                        el.style.left = `${left}px`;
                        el.style.top = `${top}px`;
                    }
                });
            });

            redrawLines();
            drawMinimap();
            fitCanvasToView();
            logMessage('> [LAYOUT] Auto-layout aligned.');
        }

        /* =====================================================================
           12. PIPELINE EXECUTION, MANIFEST ZIP & DEBOUNCED LIVE PREVIEW
           ===================================================================== */
        async function transformFilesByNode(node, files, branchPort = 'true', indexOffset = 0) {
            const list = Array.isArray(files) ? [...files] : [];
            if (!node || !nodeRegistry[node.type]) return list;

            if (node.config?.muted && node.type !== 'Asset Upload') {
                return list;
            }

            if (nodeRegistry[node.type].isCustomGroup) {
                const out = [];
                for (let i = 0; i < list.length; i++) {
                    const idx = list.length === 1 ? indexOffset : i;
                    out.push(await execCustomNodeGroup(list[i], node, idx));
                }
                return out;
            }

            if (node.type === 'Branch Filter') return execFilterBranch(list, node.config, branchPort);
            if (node.type === 'Contact Sheet') return execContactSheet(list, node.config);
            if (node.type === 'Platform Multi-Export') {
                const out = [];
                for (const f of list) {
                    const expanded = await execPlatformMultiExport(f, node.config);
                    out.push(...expanded);
                }
                return out;
            }

            const out = [];
            for (let i = 0; i < list.length; i++) {
                const file = list[i];
                const idx = list.length === 1 ? indexOffset : i;
                if (!file.type || !file.type.startsWith('image/')) {
                    out.push(file);
                    continue;
                }

                switch (node.type) {
                    case 'Asset Upload':
                        out.push(file);
                        break;
                    case 'Image Resize':
                        out.push(await execResize(file, node.config));
                        break;
                    case 'Round Corner':
                        out.push(await execRoundCorner(file, node.config));
                        break;
                    case 'Image Crop':
                        out.push(await execCrop(file, node.config));
                        break;
                    case 'Smart Canvas':
                        out.push(await execSmartCanvasPreset(file, node.config));
                        break;
                    case 'Auto Aspect Fit':
                        out.push(await execAutoAspectSmartFit(file, node.config));
                        break;
                    case 'Watermark':
                        out.push(await execWatermark(file, node.config, watermarkLogoBase64));
                        break;
                    case 'Caption Overlay':
                        out.push(await execCaptionOverlay(file, node.config));
                        break;
                    case 'Border & Shadow':
                        out.push(await execBorderAndShadow(file, node.config));
                        break;
                    case 'Color Filter':
                        out.push(await execColorFilter(file, node.config));
                        break;
                    case 'Duotone / LUT':
                        out.push(await execDuotonePreset(file, node.config));
                        break;
                    case 'Smart Batch Rename':
                        out.push(await execSmartBatchRename(file, node.config, idx));
                        break;
                    case 'File Rename':
                        out.push(await execLegacyFileRename(file, node.config));
                        break;
                    case 'Compression Optimizer':
                        out.push(await execCompressionOptimizer(file, node.config));
                        break;
                    case 'ZIP Archive':
                    default:
                        out.push(file);
                        break;
                }
            }
            return out;
        }

        function deduplicateFilesByName(files) {
            const seen = new Set();
            const out = [];
            for (const f of files || []) {
                const k = f._archiveFolder || f.name || 'asset';
                if (!seen.has(k)) {
                    seen.add(k);
                    out.push(f);
                }
            }
            return out;
        }

        async function evaluateGraphForFiles(seedFiles, options = {}) {
            const { recordTiming = false, stopAtNodeId = null, onZipNode = null, logFn = null } = options;
            const ids = Object.keys(nodesData);
            if (!ids.length) return { files: seedFiles || [], activeChain: [], pinnedFiles: null };

            const incomingMap = {};
            ids.forEach((id) => { incomingMap[id] = []; });
            connections.forEach((c) => {
                if (incomingMap[c.to]) incomingMap[c.to].push(c);
            });

            const roots = ids.filter((id) => incomingMap[id].length === 0);
            const startNodes = roots.length ? roots : [ids[0]];

            const nodeIncomingBuckets = {};
            const satisfiedCounts = {};
            ids.forEach((id) => {
                nodeIncomingBuckets[id] = [];
                satisfiedCounts[id] = 0;
            });
            startNodes.forEach((id) => { nodeIncomingBuckets[id].push(seedFiles || []); });

            const activeChain = [];
            let pinnedFiles = null;
            const queue = [...startNodes];
            let steps = 0;

            while (queue.length > 0 && steps < 140) {
                steps += 1;
                const nodeId = queue.shift();
                const node = nodesData[nodeId];
                if (!node) continue;

                const expectedIn = incomingMap[nodeId].length;
                if (expectedIn > 0 && satisfiedCounts[nodeId] < expectedIn) {
                    queue.push(nodeId);
                    continue;
                }

                const mergedInput = expectedIn === 0
                    ? (nodeIncomingBuckets[nodeId][0] || [])
                    : deduplicateFilesByName(nodeIncomingBuckets[nodeId].flat());

                if (recordTiming) setNodeExecutionStatus(nodeId, 'running');
                const t0 = performance.now();

                let processed = mergedInput;
                try {
                    processed = await transformFilesByNode(node, mergedInput, 'true', activePreviewIndex);
                    const elapsed = performance.now() - t0;
                    if (recordTiming) setNodeExecutionStatus(nodeId, 'done', elapsed);
                    if (!node.config?.muted && !activeChain.includes(node.type) && node.type !== 'ZIP Archive') {
                        activeChain.push(node.type);
                    }
                    if (stopAtNodeId && nodeId === stopAtNodeId) {
                        pinnedFiles = processed;
                    }
                    if (logFn) {
                        const suffix = node.config?.muted ? ' [MUTED]' : '';
                        logFn(`   ↳ [${node.type}${suffix}] ${mergedInput.length} → ${processed.length} (${Math.round(elapsed)}ms)`);
                    }
                } catch (err) {
                    const elapsed = performance.now() - t0;
                    if (recordTiming) setNodeExecutionStatus(nodeId, 'error', elapsed, err.message);
                    if (logFn) logFn(`   ↳ [ERROR] ${node.type}: ${err.message}`);
                }

                if (node.type === 'ZIP Archive' && !node.config?.muted && typeof onZipNode === 'function') {
                    await onZipNode(node, processed, activeChain);
                }

                const outConns = connections.filter((c) => c.from === nodeId);
                for (const conn of outConns) {
                    const portId = conn.fromPort || 'out';
                    let branchFiles = processed;
                    if (node.type === 'Branch Filter' && !node.config?.muted) {
                        branchFiles = await execFilterBranch(mergedInput, node.config, portId);
                    }
                    nodeIncomingBuckets[conn.to].push(branchFiles);
                    satisfiedCounts[conn.to] += 1;
                    if (!queue.includes(conn.to)) queue.push(conn.to);
                }
            }

            const finalFiles = deduplicateFilesByName(Object.values(nodeIncomingBuckets).flat());
            return {
                files: pinnedFiles && pinnedFiles.length ? pinnedFiles : (finalFiles.length ? finalFiles : seedFiles),
                activeChain
            };
        }

        let previewDebounceTimer = null;
        let latestPreviewFile = null;

        function scheduleLivePreview() {
            clearTimeout(previewDebounceTimer);
            previewDebounceTimer = setTimeout(renderLivePreview, 120);
        }

        async function renderLivePreview() {
            const token = ++previewRenderToken;
            const canvas = document.getElementById('live-preview-canvas');
            const badge = document.getElementById('preview-status-badge');
            const dimEl = document.getElementById('preview-dimensions');
            const sizeEl = document.getElementById('preview-est-size');
            const nameEl = document.getElementById('preview-filename');
            const chainEl = document.getElementById('preview-active-chain');
            const fullBeforeImg = document.getElementById('before-full-img');
            const clipBeforeImg = document.getElementById('before-clipped-img');

            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            if (!uploadedDesignFiles.length) {
                canvas.width = 360;
                canvas.height = 220;
                ctx.clearRect(0, 0, 360, 220);
                if (dimEl) dimEl.textContent = 'No asset';
                if (sizeEl) sizeEl.textContent = '—';
                if (nameEl) nameEl.textContent = '—';
                if (chainEl) chainEl.textContent = '—';
                if (badge) badge.textContent = 'IDLE';
                return;
            }

            const idx = Math.max(0, Math.min(uploadedDesignFiles.length - 1, activePreviewIndex));
            const sourceFile = uploadedDesignFiles[idx];
            if (badge) badge.textContent = 'RENDER';

            const beforeUrl = URL.createObjectURL(sourceFile);
            if (fullBeforeImg) fullBeforeImg.src = beforeUrl;
            if (clipBeforeImg) clipBeforeImg.src = beforeUrl;

            const activePinId = pinnedPreviewNodeId && nodesData[pinnedPreviewNodeId] ? pinnedPreviewNodeId : null;

            try {
                const { files, activeChain } = await evaluateGraphForFiles([sourceFile], {
                    recordTiming: false,
                    stopAtNodeId: activePinId
                });

                if (token !== previewRenderToken) {
                    URL.revokeObjectURL(beforeUrl);
                    return;
                }

                const resultFile = (files && files[0]) || sourceFile;
                latestPreviewFile = resultFile;

                if (chainEl) {
                    const label = activePinId ? `${activeChain.join(' → ')} [Pinned: ${nodesData[activePinId].type}]` : (activeChain.join(' → ') || 'Pass-through');
                    chainEl.textContent = label;
                    chainEl.title = label;
                }

                if (resultFile.type && resultFile.type.startsWith('image/')) {
                    const resImg = await loadImageFromFile(resultFile);
                    canvas.width = resImg.width;
                    canvas.height = resImg.height;
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(resImg, 0, 0);
                    if (dimEl) dimEl.textContent = `${resImg.width} × ${resImg.height} px`;
                } else if (dimEl) {
                    dimEl.textContent = 'Non-image';
                }

                if (sizeEl) sizeEl.textContent = formatByteSize(resultFile.size);
                if (nameEl) nameEl.textContent = resultFile._archiveFolder || resultFile.name || sourceFile.name;
                if (badge) badge.textContent = activePinId ? 'PINNED' : 'LIVE';

                applyPreviewViewModeDOM();
                updateSafeZoneOverlay();
            } catch (err) {
                if (badge) badge.textContent = 'ERR';
                logMessage(`> [PREVIEW] ${err.message}`);
            } finally {
                setTimeout(() => URL.revokeObjectURL(beforeUrl), 2500);
            }
        }

        async function executeDesignWorkflow() {
            logMessage('> [RUN] Executing studio pipeline...');
            Object.keys(nodesData).forEach((id) => setNodeExecutionStatus(id, 'ready', null, ''));

            const seed = (uploadedDesignFiles || []).map((f) => new File([f], f.name, { type: f.type }));

            await evaluateGraphForFiles(seed, {
                recordTiming: true,
                logFn: logMessage,
                onZipNode: async (zipNode, zipFiles, activeChain) => {
                    if (typeof JSZip === 'undefined' || typeof saveAs === 'undefined') {
                        logMessage('   ↳ [ERROR] JSZip or FileSaver unavailable.');
                        return;
                    }
                    const rawName = (zipNode.config.fileName || 'heinpop_bundle.zip').trim();
                    const zipName = rawName.toLowerCase().endsWith('.zip') ? rawName : `${rawName}.zip`;
                    const subFolderName = String(zipNode.config.subfolder || '').trim().replace(/^\/+|\/+$/g, '');

                    const zip = new JSZip();
                    const targetFolder = subFolderName ? zip.folder(subFolderName) : zip;
                    const manifestItems = [];

                    if (zipFiles?.length) {
                        zipFiles.forEach((f, idx) => {
                            const entryPath = f._archiveFolder || f.name || `asset_${idx + 1}.png`;
                            targetFolder.file(entryPath, f);
                            manifestItems.push({ index: idx + 1, path: entryPath, bytes: f.size || 0, type: f.type || 'image/png' });
                        });
                    } else {
                        targetFolder.file('readme.txt', 'No assets reached this ZIP Archive node.');
                    }

                    if (zipNode.config.includeManifest !== false) {
                        const manifestObj = {
                            studio: 'HeinPop // Pro Studio Workflow',
                            generatedAt: new Date().toISOString(),
                            creator: studioAccountState.displayName,
                            handle: studioAccountState.handle,
                            pipeline: activeChain,
                            totalFiles: manifestItems.length,
                            files: manifestItems
                        };
                        targetFolder.file('manifest.json', JSON.stringify(manifestObj, null, 2));
                        const txtLines = [
                            'HEINPOP // PRO STUDIO WORKFLOW — DELIVERY MANIFEST',
                            `Generated: ${manifestObj.generatedAt}`,
                            `Creator: ${manifestObj.creator} (${manifestObj.handle})`,
                            `Pipeline: ${activeChain.join(' -> ') || 'Direct'}`,
                            `Total Assets: ${manifestItems.length}`,
                            '--------------------------------------------------',
                            ...manifestItems.map((m) => `#${m.index}  ${m.path}  (${formatByteSize(m.bytes)})`)
                        ];
                        targetFolder.file('manifest.txt', txtLines.join('\n'));
                    }

                    const blob = await zip.generateAsync({ type: 'blob' });
                    saveAs(blob, zipName);
                    logMessage(`   ↳ [ZIP] Saved ${zipName} (${formatByteSize(blob.size)}) with handover manifest.`);
                }
            });

            drawMinimap();
            logMessage('> [RUN] Pipeline completed.');
        }

        /* =====================================================================
           13. SAFE ZONE GUIDE, PREVIEW CONTROLS, SPLIT HANDLE & JSON I/O
           ===================================================================== */
        function setSafeZoneGuide(mode) {
            activeSafeZoneMode = mode || 'off';
            updateSafeZoneOverlay();
        }

        function updateSafeZoneOverlay() {
            const overlay = document.getElementById('safe-zone-overlay');
            const box = document.getElementById('safe-zone-box');
            const tag = document.getElementById('safe-zone-tag');
            if (!overlay || !box || !tag) return;

            if (activeSafeZoneMode === 'off') {
                overlay.classList.remove('active');
                return;
            }

            overlay.classList.add('active');
            if (activeSafeZoneMode === 'story_9_16') {
                box.style.left = '8%';
                box.style.right = '8%';
                box.style.top = '14%';
                box.style.bottom = '20%';
                tag.textContent = '9:16 SAFE ZONE';
            } else if (activeSafeZoneMode === 'feed_4_5') {
                box.style.left = '6%';
                box.style.right = '6%';
                box.style.top = '6%';
                box.style.bottom = '6%';
                tag.textContent = '4:5 FEED SAFE ZONE';
            } else {
                box.style.left = '7%';
                box.style.right = '7%';
                box.style.top = '8%';
                box.style.bottom = '8%';
                tag.textContent = '16:9 SAFE ZONE';
            }
        }

        function refreshAssetPills() {
            const strip = document.getElementById('asset-pills-strip');
            if (!strip) return;
            if (!uploadedDesignFiles.length) {
                strip.innerHTML = `<span style="font-size:0.63rem; color:var(--text-deep-muted);">No assets</span>`;
                return;
            }
            strip.innerHTML = uploadedDesignFiles.map((f, idx) => {
                const active = idx === activePreviewIndex ? 'active' : '';
                return `<button class="asset-pill ${active}" onclick="selectPreviewAsset(${idx})" data-hint="Preview ${escapeAttr(f.name)}">#${idx + 1} ${escapeHtml(f.name)}</button>`;
            }).join('');
        }

        function selectPreviewAsset(idx) {
            activePreviewIndex = parseInt(idx, 10) || 0;
            refreshAssetPills();
            scheduleLivePreview();
        }

        function setPreviewViewMode(mode) {
            previewViewMode = mode;
            ['split', 'after', 'before'].forEach((m) => {
                const btn = document.getElementById(`mode-btn-${m}`);
                if (btn) btn.classList.toggle('active', m === mode);
            });
            applyPreviewViewModeDOM();
        }

        function applyPreviewViewModeDOM() {
            const canvas = document.getElementById('live-preview-canvas');
            const fullBefore = document.getElementById('before-full-img');
            const clipLayer = document.getElementById('before-clip-layer');
            const handleGrip = document.getElementById('split-handle-grip');
            const splitBar = document.getElementById('split-slider-bar');
            const badgeBefore = document.getElementById('badge-before');
            const badgeAfter = document.getElementById('badge-after');
            if (!canvas || !fullBefore || !clipLayer) return;

            if (previewViewMode === 'before') {
                canvas.style.display = 'none';
                fullBefore.style.display = 'block';
                clipLayer.style.display = 'none';
                if (handleGrip) handleGrip.style.display = 'none';
                if (splitBar) splitBar.classList.remove('visible');
                if (badgeBefore) badgeBefore.style.display = 'block';
                if (badgeAfter) badgeAfter.style.display = 'none';
            } else if (previewViewMode === 'after') {
                canvas.style.display = 'block';
                fullBefore.style.display = 'none';
                clipLayer.style.display = 'none';
                if (handleGrip) handleGrip.style.display = 'none';
                if (splitBar) splitBar.classList.remove('visible');
                if (badgeBefore) badgeBefore.style.display = 'none';
                if (badgeAfter) badgeAfter.style.display = 'block';
            } else {
                canvas.style.display = 'block';
                fullBefore.style.display = 'none';
                clipLayer.style.display = 'block';
                if (handleGrip) handleGrip.style.display = 'flex';
                if (splitBar) splitBar.classList.add('visible');
                if (badgeBefore) badgeBefore.style.display = 'block';
                if (badgeAfter) badgeAfter.style.display = 'block';
                const rangeEl = document.getElementById('split-range');
                updateSplitDivider(rangeEl ? rangeEl.value : 50);
            }
        }

        function updateSplitDivider(pct) {
            const clamped = Math.max(0, Math.min(100, parseFloat(pct) || 0));
            const rangeEl = document.getElementById('split-range');
            const clipLayer = document.getElementById('before-clip-layer');
            const handleGrip = document.getElementById('split-handle-grip');
            const pctLabel = document.getElementById('split-pct');
            const canvas = document.getElementById('live-preview-canvas');
            const clipImg = document.getElementById('before-clipped-img');

            if (rangeEl && String(rangeEl.value) !== String(Math.round(clamped))) {
                rangeEl.value = String(Math.round(clamped));
            }
            if (clipLayer) clipLayer.style.width = `${clamped}%`;
            if (handleGrip) handleGrip.style.left = `${clamped}%`;
            if (pctLabel) pctLabel.textContent = `${Math.round(clamped)}%`;

            if (canvas && clipImg) {
                const rect = canvas.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    clipImg.style.width = `${rect.width}px`;
                    clipImg.style.height = `${rect.height}px`;
                }
            }
        }

        function initDraggableSplitHandle() {
            const grip = document.getElementById('split-handle-grip');
            const compBox = document.getElementById('comparison-container');
            if (!grip || !compBox) return;

            let draggingSplit = false;

            const onMove = (e) => {
                if (!draggingSplit) return;
                const rect = compBox.getBoundingClientRect();
                if (!rect.width) return;
                const pct = ((e.clientX - rect.left) / rect.width) * 100;
                updateSplitDivider(pct);
            };

            const onUp = () => {
                if (!draggingSplit) return;
                draggingSplit = false;
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };

            grip.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                draggingSplit = true;
                document.addEventListener('mousemove', onMove);
                document.addEventListener('mouseup', onUp);
            });
        }

        function downloadCurrentPreviewImage() {
            if (!latestPreviewFile || typeof saveAs === 'undefined') {
                logMessage('> [WARN] No preview asset ready.');
                return;
            }
            saveAs(latestPreviewFile, latestPreviewFile.name);
            logMessage(`> [SAVE] Exported ${latestPreviewFile.name}`);
        }

        function exportWorkflowJSON() {
            const payload = {
                app: 'HeinPop // Pro Studio Workflow',
                schema: 'heinpop-image-studio-v12',
                exportedAt: new Date().toISOString(),
                account: { ...studioAccountState },
                workspaceLayout: { ...workspaceLayoutState },
                customPresets: customUserPresets,
                customNodeGroups,
                nodes: nodesData,
                positions: nodePositions,
                groupFrames,
                connections
            };
            const text = JSON.stringify(payload, null, 2);
            if (typeof saveAs !== 'undefined') {
                saveAs(new Blob([text], { type: 'application/json' }), 'heinpop-studio-workflow.json');
            }
            logMessage('> [JSON] Exported workflow JSON.');
        }

        function triggerWorkflowJSONImport() {
            document.getElementById('json-import-input')?.click();
        }

        function handleWorkflowJSONImport(input) {
            const file = input?.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const parsed = JSON.parse(e.target?.result || '{}');
                    if (!parsed.nodes || typeof parsed.nodes !== 'object') {
                        throw new Error('Invalid JSON structure: nodes missing.');
                    }

                    if (Array.isArray(parsed.customNodeGroups) && parsed.customNodeGroups.length) {
                        const existingGrpIds = new Set(customNodeGroups.map((g) => g.id));
                        parsed.customNodeGroups.forEach((g) => {
                            if (g && g.name && !existingGrpIds.has(g.id)) {
                                customNodeGroups.push(g);
                                registerCustomGroupInRegistry(g);
                            }
                        });
                    }

                    pushHistorySnapshot();
                    const nextNodes = {};
                    const nextPos = {};
                    Object.entries(parsed.nodes).forEach(([id, entry], idx) => {
                        if (entry && entry.type && nodeRegistry[entry.type]) {
                            nextNodes[id] = {
                                type: entry.type,
                                config: { ...nodeRegistry[entry.type].defaultConfig, ...(entry.config || {}) }
                            };
                            nextPos[id] = parsed.positions?.[id] || { left: 36 + (idx % 3) * 270, top: 82 };
                        }
                    });

                    nodesData = nextNodes;
                    nodePositions = nextPos;
                    groupFrames = Array.isArray(parsed.groupFrames) ? parsed.groupFrames : [];
                    connections = Array.isArray(parsed.connections)
                        ? parsed.connections.filter((c) => nodesData[c.from] && nodesData[c.to])
                        : [];
                    nodeStatusMap = {};
                    if (pinnedPreviewNodeId && !nodesData[pinnedPreviewNodeId]) pinnedPreviewNodeId = null;

                    if (parsed.account && typeof parsed.account === 'object') {
                        studioAccountState = { ...studioAccountState, ...parsed.account };
                    }

                    if (Array.isArray(parsed.customPresets) && parsed.customPresets.length) {
                        const existingIds = new Set(customUserPresets.map((p) => p.id));
                        parsed.customPresets.forEach((p) => {
                            if (p && p.name && !existingIds.has(p.id)) customUserPresets.push(p);
                        });
                    }

                    if (parsed.workspaceLayout && typeof parsed.workspaceLayout === 'object') {
                        Object.assign(workspaceLayoutState, parsed.workspaceLayout);
                    }

                    await persistAllStudioDataToCloudAndLocal();
                    renderPresetSelector();
                    renderSidebarAndToolbox();
                    applyWorkspaceLayoutDOM();
                    renderInitialNodesOnCanvas();
                    updatePinPreviewUI();
                    scheduleLivePreview();
                    logMessage(`> [JSON] Imported "${file.name}".`);
                } catch (err) {
                    logMessage(`> [JSON ERROR] ${err.message}`);
                } finally {
                    input.value = '';
                }
            };
            reader.readAsText(file);
        }

        function clearExecutionLogs() {
            const box = document.getElementById('log-box');
            if (box) box.textContent = '> Logs cleared.';
        }

        function logMessage(msg) {
            const box = document.getElementById('log-box');
            if (!box) return;
            const line = document.createElement('div');
            line.textContent = String(msg ?? '');
            box.appendChild(line);
            box.scrollTop = box.scrollHeight;
        }

        function initThemeToggle() {
            const btn = document.getElementById('theme-toggle');
            const htmlEl = document.documentElement;
            if (!btn || !htmlEl) return;
            btn.addEventListener('click', () => {
                htmlEl.classList.toggle('dark-theme');
                htmlEl.classList.toggle('light-theme');
                const icon = btn.querySelector('.material-symbols-outlined');
                if (icon) {
                    icon.textContent = htmlEl.classList.contains('dark-theme') ? 'light_mode' : 'dark_mode';
                }
                drawMinimap();
            });
        }

        /* =====================================================================
           13B. DELIBERATE FLOATING HOVER HINT ENGINE (550ms DELAY)
           ===================================================================== */
        function initStudioHoverHints() {
            const tooltip = document.getElementById('studio-hover-tooltip');
            if (!tooltip) return;

            let activeTarget = null;
            let showTimer = null;

            const resolveHint = (el) => {
                if (!el || el === document.body || el === document.documentElement) return null;
                if (el.hasAttribute('data-hint')) {
                    const text = el.getAttribute('data-hint');
                    if (text && text.trim()) return text.trim();
                }
                if (el.hasAttribute('title')) {
                    const t = el.getAttribute('title');
                    if (t && t.trim()) {
                        el.setAttribute('data-hint', t.trim());
                        el.removeAttribute('title');
                        return t.trim();
                    }
                }
                return null;
            };

            const positionTooltip = (clientX, clientY) => {
                const pad = 12;
                const rect = tooltip.getBoundingClientRect();
                const w = rect.width || 240;
                const h = rect.height || 44;

                let left = clientX + 14;
                let top = clientY + 14;

                if (left + w + pad > window.innerWidth) {
                    left = Math.max(pad, clientX - w - 12);
                }
                if (top + h + pad > window.innerHeight) {
                    top = Math.max(pad, clientY - h - 12);
                }

                tooltip.style.left = `${Math.round(left)}px`;
                tooltip.style.top = `${Math.round(top)}px`;
            };

            const hideTooltip = () => {
                clearTimeout(showTimer);
                activeTarget = null;
                tooltip.classList.remove('visible');
                tooltip.setAttribute('aria-hidden', 'true');
            };

            document.addEventListener('mouseover', (e) => {
                if (window.matchMedia && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
                    return;
                }
                let cur = e.target;
                let foundEl = null;
                let foundHint = null;

                while (cur && cur !== document.body && cur !== document.documentElement) {
                    const h = resolveHint(cur);
                    if (h) {
                        foundEl = cur;
                        foundHint = h;
                        break;
                    }
                    cur = cur.parentElement;
                }

                if (!foundEl || !foundHint) {
                    hideTooltip();
                    return;
                }

                if (activeTarget === foundEl && tooltip.classList.contains('visible')) {
                    positionTooltip(e.clientX, e.clientY);
                    return;
                }

                activeTarget = foundEl;
                clearTimeout(showTimer);
                showTimer = setTimeout(() => {
                    if (activeTarget !== foundEl) return;
                    tooltip.innerHTML = `<span class="studio-hover-tooltip-kicker">Hint</span>${escapeHtml(foundHint)}`;
                    tooltip.classList.add('visible');
                    tooltip.setAttribute('aria-hidden', 'false');
                    positionTooltip(e.clientX, e.clientY);
                }, 550);
            });

            document.addEventListener('mousemove', (e) => {
                if (tooltip.classList.contains('visible')) {
                    positionTooltip(e.clientX, e.clientY);
                }
            });

            document.addEventListener('mousedown', hideTooltip);
            document.addEventListener('scroll', hideTooltip, true);
            window.addEventListener('blur', hideTooltip);
        }

        window.addEventListener('keyup', (e) => {
            if (e.code === 'Space') {
                isSpacePanHeld = false;
                updateCanvasPanCursorMode();
            }
            if (e.key && e.key.toLowerCase() === 'h') {
                isHPanHeld = false;
                updateCanvasPanCursorMode();
            }
        });

        window.addEventListener('blur', () => {
            isSpacePanHeld = false;
            isHPanHeld = false;
            isPanning = false;
            updateCanvasPanCursorMode();
        });

        window.addEventListener('keydown', (e) => {
            const modalOpen = document.getElementById('studio-modal-backdrop')?.classList.contains('open');
            const aiModalOpen = document.getElementById('ai-studio-modal-backdrop')?.classList.contains('open');
            const loginModalOpen = document.getElementById('loginModal')?.classList.contains('active');
            const quickMenuOpen = document.getElementById('quick-node-menu')?.classList.contains('open');

            if (e.key === 'Escape') {
                if (modalOpen) {
                    e.preventDefault();
                    closeStudioModal();
                    return;
                }
                if (aiModalOpen) {
                    e.preventDefault();
                    closeAIStudioModal();
                    return;
                }
                if (loginModalOpen) {
                    e.preventDefault();
                    closeLoginModal();
                    return;
                }
                if (quickMenuOpen) {
                    e.preventDefault();
                    closeQuickNodeMenu();
                    return;
                }
                selectedWireId = null;
                selectedFrameId = null;
                deselectAllNodes();
                renderGroupFramesDOM();
                redrawLines();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (modalOpen && activeModalTab === 'palette') closeStudioModal();
                else openStudioModal('palette');
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                executeDesignWorkflow();
                return;
            }

            if (e.key === 'F5') {
                e.preventDefault();
                executeDesignWorkflow();
                return;
            }

            if (isTextInputFocused(e.target)) {
                return;
            }

            if (e.key === '?') {
                e.preventDefault();
                if (modalOpen && activeModalTab === 'shortcuts') closeStudioModal();
                else openStudioModal('shortcuts');
                return;
            }

            if (e.code === 'Space') {
                e.preventDefault();
                isSpacePanHeld = true;
                updateCanvasPanCursorMode();
                return;
            }

            if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                isHPanHeld = true;
                updateCanvasPanCursorMode();
                return;
            }

            if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                toggleGraphFocusMode();
                return;
            }

            if (e.shiftKey && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                openQuickNodeMenu();
                return;
            }

            if (e.shiftKey && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                duplicateSelectedNode();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                selectAllNodesOnCanvas();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) redoHistory();
                else undoHistory();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                redoHistory();
                return;
            }

            if (!e.ctrlKey && !e.metaKey && !e.altKey) {
                const k = e.key.toLowerCase();
                if (k === 'f') {
                    e.preventDefault();
                    fitCanvasToView();
                } else if (k === '0') {
                    e.preventDefault();
                    resetCanvasView();
                } else if (k === 'm') {
                    e.preventDefault();
                    toggleMuteSelectedNode();
                } else if (k === 'p') {
                    e.preventDefault();
                    if (selectedNodeId) togglePinPreviewNode(selectedNodeId);
                } else if (k === '1') {
                    e.preventDefault();
                    setPreviewViewMode('split');
                } else if (k === '2') {
                    e.preventDefault();
                    setPreviewViewMode('after');
                } else if (k === '3') {
                    e.preventDefault();
                    setPreviewViewMode('before');
                } else if (k === 'g') {
                    e.preventDefault();
                    createGroupFrame();
                }
            }

            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (selectedWireId) {
                    e.preventDefault();
                    pushHistorySnapshot();
                    connections = connections.filter((c) => c.id !== selectedWireId);
                    selectedWireId = null;
                    redrawLines();
                    drawMinimap();
                    scheduleLivePreview();
                } else if (selectedNodeId) {
                    e.preventDefault();
                    removeNode(selectedNodeId);
                } else if (selectedFrameId) {
                    e.preventDefault();
                    deleteGroupFrame(selectedFrameId);
                }
            }
        });

        window.addEventListener('resize', () => {
            redrawLines();
            drawMinimap();
            updateSafeZoneOverlay();
            if (previewViewMode === 'split') {
                const rangeEl = document.getElementById('split-range');
                updateSplitDivider(rangeEl ? rangeEl.value : 50);
            }
        });

        window.onload = () => {
            if (window.innerWidth <= 1024) {
                workspaceLayoutState.toolboxOpen = false;
                workspaceLayoutState.inspectorOpen = false;
            }
            loadAccountAndGroupsFromStorage();
            loadCustomPresetsFromStorage();
            initThemeToggle();
            initStudioHoverHints();
            initPanelSplitters();
            initDraggableSplitHandle();
            renderPresetSelector();
            renderSidebarAndToolbox();
            applyWorkspaceLayoutDOM();
            refreshAssetPills();
            renderInitialNodesOnCanvas();
            updateCanvasTransform();
            updateUndoRedoButtons();
            updatePinPreviewUI();
            scheduleLivePreview();
        };
