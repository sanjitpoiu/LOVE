/**
 * CupidsLink - Interactive Proposal App JS
 * Features: URL configuration decoding, escaping 'No' button logic, and Canvas heart/confetti particle engine.
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- STATE ---
  let proposalData = null;
  let animationFrameId = null;
  let particlesArray = [];
  let celebrationActive = false;
  let selectedActivity = '🍣 Sushi Dinner';
  let selectedDate = '';
  let customImageBase64 = null;
  let customBgImagesBase64 = [];
  let isUploadProcessing = false;

  const MAX_SAFE_URL_LENGTH = 48000;
  const MAX_BG_IMAGES = 5;

  const noQuotes = [
    "No 😢",
    "Are you sure? 🥺",
    "No way! 😂",
    "Try again! 😜",
    "Click YES instead! 👉👈",
    "Error 404: No not found 🚫",
    "Access Denied 🔒",
    "Nice try! 🏃‍♂️",
    "Can't touch this! 🕺",
    "Oops! Missed me! 💨",
    "Think again! 💭",
    "But why? 💔",
    "You can't click me! 😝",
    "Choose YES! 💕",
    "Not an option! 🛑"
  ];

  // --- DOM ELEMENTS ---
  const creatorContainer = document.getElementById('creator-container');
  const recipientContainer = document.getElementById('recipient-container');
  const celebrationContainer = document.getElementById('celebration-container');
  const errorContainer = document.getElementById('error-container');
  const errorMessageEl = document.getElementById('error-message');
  const bgEffects = document.getElementById('bg-effects');
  
  // Creator elements
  const proposalForm = document.getElementById('proposal-form');
  const inputYourName = document.getElementById('input-your-name');
  const inputHerName = document.getElementById('input-her-name');
  const inputQuestion = document.getElementById('input-question');
  const inputSuccessMsg = document.getElementById('input-success-msg');
  const btnGenerate = document.getElementById('btn-generate');
  const generateStatus = document.getElementById('generate-status');
  const resultBox = document.getElementById('result-box');
  const outputUrl = document.getElementById('output-url');
  const btnCopy = document.getElementById('btn-copy');
  const btnWhatsapp = document.getElementById('btn-whatsapp');
  const btnPreview = document.getElementById('btn-preview');
  const themeOptions = document.querySelectorAll('.theme-option');
  
  // Preview mockup elements
  const previewFrame = document.getElementById('preview-frame');
  const mockSalutation = document.querySelector('.mock-salutation');
  const mockQuestion = document.querySelector('.mock-question');
  
  // Recipient elements
  const envelopeWrapper = document.getElementById('envelope-wrapper');
  const envelopeClickTarget = document.getElementById('envelope-click-target');
  const mainEnvelope = document.getElementById('main-envelope');
  const proposalLetter = document.getElementById('proposal-letter');
  const recipientNamePlch = document.querySelectorAll('.recipient-name');
  const senderNamePlch = document.querySelectorAll('.sender-placeholder');
  const proposalQuestionEl = document.getElementById('proposal-question');
  const btnLoveYes = document.getElementById('btn-love-yes');
  const btnLoveNo = document.getElementById('btn-love-no');
  
  // Celebration elements
  const canvas = document.getElementById('celebration-canvas');
  const ctx = canvas.getContext('2d');
  const celebrationMessageEl = document.getElementById('celebration-message');
  const senderNameEl = document.querySelector('.sender-name');
  const btnReplySuccess = document.getElementById('btn-reply-success');
  
  // Audio elements
  const loveMusic = document.getElementById('love-music');
  const musicToggle = document.getElementById('music-toggle');

  // Read proposal payload from URL hash (new) or query string (legacy).
  // Hash is never sent to the server, so long image links always load index.html.
  function getEncodedProposalFromUrl() {
    const hash = window.location.hash.slice(1);
    if (hash) {
      if (hash.startsWith('p=')) return hash.slice(2);
      return hash;
    }
    return new URLSearchParams(window.location.search).get('p');
  }

  function buildProposalUrl(encoded) {
    const base = window.location.href.split('#')[0];
    return `${base}#p=${encoded}`;
  }

  // --- 1. INITIALIZATION & ROUTING ---
  async function init() {
    hideAllViews();

    const encodedData = getEncodedProposalFromUrl();
    let initialBg = 'roses';
    let initialCbg = [];

    if (encodedData) {
      try {
        proposalData = await decodeProposalData(encodedData);
        initialBg = proposalData.bg || 'roses';
        initialCbg = proposalData.cbg || [];
      } catch (e) {
        console.error('Failed to decode proposal parameters:', e);
        setupErrorView(
          'This link is broken or incomplete. If custom photos were used, the link may have been too long — ask the sender to create a new one with fewer images.'
        );
        return;
      }
    }

    initBackgroundParticles(initialBg, initialCbg);

    if (encodedData && proposalData) {
      setupRecipientView(proposalData);
    } else if (!encodedData) {
      setupCreatorView();
    } else {
      setupErrorView('We could not read this proposal link. Please ask for a new one.');
    }
  }

  function hideAllViews() {
    creatorContainer.classList.add('hidden');
    recipientContainer.classList.add('hidden');
    celebrationContainer.classList.add('hidden');
    if (errorContainer) errorContainer.classList.add('hidden');
  }

  function setupErrorView(message) {
    hideAllViews();
    if (errorContainer) {
      errorContainer.classList.remove('hidden');
      if (errorMessageEl) errorMessageEl.textContent = message;
    } else {
      setupCreatorView();
    }
  }

  // Compress JSON string using Deflate (modern browsers) or return null
  async function compressString(str) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const bytes = new TextEncoder().encode(str);
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
      const buffer = await new Response(stream).arrayBuffer();
      const bin = String.fromCharCode(...new Uint8Array(buffer));
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (err) {
      console.warn('Compression failed:', err);
      return null;
    }
  }

  async function decompressString(compressedB64Url) {
    const padded = compressedB64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const b64 = padded + '='.repeat(padLen);
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return await new Response(stream).text();
  }

  // Decode URL parameters safely handling Unicode/Emojis and compressed payloads
  async function decodeProposalData(str) {
    const cleanStr = str.replace(/ /g, '+').replace(/[\r\n\t]/g, '');

    if (cleanStr.startsWith('z.')) {
      const jsonStr = await decompressString(cleanStr.slice(2));
      return JSON.parse(jsonStr);
    }

    try {
      const decodedJson = decodeURIComponent(escape(atob(cleanStr)));
      return JSON.parse(decodedJson);
    } catch (err) {
      return JSON.parse(atob(cleanStr));
    }
  }

  // Encode configurations safely handling Unicode/Emojis
  async function encodeProposalData(obj) {
    const jsonStr = JSON.stringify(obj);
    const compressed = await compressString(jsonStr);
    if (compressed) {
      return `z.${compressed}`;
    }
    return btoa(unescape(encodeURIComponent(jsonStr)));
  }

  // Sanitize image base64 data to replace corrupted header /9f/ with /9j/
  function sanitizeImageData(imgData) {
    if (typeof imgData !== 'string') return imgData;
    if (imgData.startsWith('data:image/jpeg;base64,/9f/')) {
      return imgData.replace('data:image/jpeg;base64,/9f/', 'data:image/jpeg;base64,/9j/');
    }
    if (imgData.startsWith('data:image/jpg;base64,/9f/')) {
      return imgData.replace('data:image/jpg;base64,/9f/', 'data:image/jpeg;base64,/9j/');
    }
    return imgData;
  }

  // --- 2. CREATOR MODE LOGIC ---
  function setupCreatorView() {
    hideAllViews();
    creatorContainer.classList.remove('hidden');
    
    // Default form preview updating
    updateLivePreview();
    
    // Live update listeners
    inputYourName.addEventListener('input', updateLivePreview);
    inputHerName.addEventListener('input', updateLivePreview);
    inputQuestion.addEventListener('input', updateLivePreview);
    
    themeOptions.forEach(opt => {
      opt.addEventListener('click', () => {
        themeOptions.forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        opt.querySelector('input').checked = true;
        updateLivePreview();
      });
    });

    // Background effect change listener
    const selectBgEffect = document.getElementById('select-bg-effect');
    const customBgUploadWrap = document.getElementById('custom-bg-upload-wrap');
    if (selectBgEffect) {
      selectBgEffect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === 'custom') {
          customBgUploadWrap.classList.remove('hidden');
          initBackgroundParticles('custom', customBgImagesBase64);
        } else {
          customBgUploadWrap.classList.add('hidden');
          initBackgroundParticles(val);
        }
      });
    }

    const inputCustomBg = document.getElementById('input-custom-bg');
    if (inputCustomBg) {
      inputCustomBg.addEventListener('change', handleCustomBgUpload);
    }

    // Photo selection option change listener
    const photoOptions = document.querySelectorAll('.photo-option');
    const customImageUploadWrap = document.getElementById('custom-image-upload-wrap');
    const mainImageFitGroup = document.getElementById('main-image-fit-group');
    
    photoOptions.forEach(opt => {
      opt.addEventListener('click', () => {
        photoOptions.forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        opt.querySelector('input').checked = true;
        
        const photoVal = opt.dataset.photo;
        if (photoVal === 'custom') {
          customImageUploadWrap.classList.remove('hidden');
          mainImageFitGroup.classList.remove('hidden');
        } else {
          customImageUploadWrap.classList.add('hidden');
          mainImageFitGroup.classList.add('hidden');
        }
        
        updateLivePreview();
      });
    });

    const fileInput = document.getElementById('input-custom-image');
    if (fileInput) {
      fileInput.addEventListener('change', handleCustomImageUpload);
    }

    const selectImageFit = document.getElementById('select-image-fit');
    if (selectImageFit) {
      selectImageFit.addEventListener('change', updateLivePreview);
    }

    // Preview panel toggle buttons
    const btnPreviewEnvelope = document.getElementById('btn-preview-envelope');
    const btnPreviewPolaroid = document.getElementById('btn-preview-polaroid');
    const previewEnvelopeView = document.getElementById('preview-envelope-view');
    const previewPolaroidView = document.getElementById('preview-polaroid-view');

    if (btnPreviewEnvelope && btnPreviewPolaroid) {
      btnPreviewEnvelope.addEventListener('click', () => {
        btnPreviewEnvelope.classList.add('active');
        btnPreviewPolaroid.classList.remove('active');
        previewEnvelopeView.classList.remove('hidden');
        previewPolaroidView.classList.add('hidden');
      });

      btnPreviewPolaroid.addEventListener('click', () => {
        btnPreviewPolaroid.classList.add('active');
        btnPreviewEnvelope.classList.remove('active');
        previewPolaroidView.classList.remove('hidden');
        previewEnvelopeView.classList.add('hidden');
      });
    }

    btnGenerate.addEventListener('click', () => generateLink());
    btnCopy.addEventListener('click', copyToClipboard);
  }

  function showGenerateStatus(message, type = 'info') {
    if (!generateStatus) return;
    generateStatus.textContent = message;
    generateStatus.className = `generate-status generate-status-${type}`;
    generateStatus.classList.remove('hidden');
  }

  function hideGenerateStatus() {
    if (generateStatus) generateStatus.classList.add('hidden');
  }

  function setGenerateLoading(isLoading) {
    const label = btnGenerate.querySelector('.btn-generate-label');
    const icon = btnGenerate.querySelector('.btn-generate-icon');
    const spinner = btnGenerate.querySelector('.btn-spinner');
    btnGenerate.disabled = isLoading;
    if (label) label.textContent = isLoading ? 'Creating your link…' : 'Generate proposal link';
    if (icon) icon.classList.toggle('hidden', isLoading);
    if (spinner) spinner.classList.toggle('hidden', !isLoading);
  }

  // Re-compress a base64 image to reduce URL size
  function recompressImageDataUrl(dataUrl, maxDim, quality) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(img, 0, 0, width, height);
        resolve(tempCanvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = sanitizeImageData(dataUrl);
    });
  }

  async function buildCompactConfig() {
    const activeThemeOption = document.querySelector('.theme-option.active');
    const selectedTheme = activeThemeOption ? activeThemeOption.dataset.theme : 'rose';
    const selectedMusic = document.getElementById('select-music').value;
    const selectedBg = document.getElementById('select-bg-effect').value;
    const activePhotoOption = document.querySelector('.photo-option.active');
    let selectedPhoto = activePhotoOption ? activePhotoOption.dataset.photo : 'heart';

    if (selectedPhoto === 'custom') {
      if (!customImageBase64) return { error: 'Please upload a custom polaroid photo before generating the link.' };
      selectedPhoto = customImageBase64;
    }

    if (selectedBg === 'custom') {
      if (isUploadProcessing) return { error: 'Please wait — your background images are still processing.' };
      if (customBgImagesBase64.length === 0) {
        return { error: 'Please upload at least one background image, or choose a different background effect.' };
      }
    }

    const selectedFit = document.getElementById('select-image-fit').value;

    return {
      config: {
        from: inputYourName.value.trim(),
        to: inputHerName.value.trim(),
        q: inputQuestion.value.trim(),
        m: inputSuccessMsg.value.trim(),
        t: selectedTheme,
        msc: selectedMusic,
        bg: selectedBg,
        img: selectedPhoto,
        fit: selectedFit,
        cbg: selectedBg === 'custom' ? [...customBgImagesBase64] : []
      }
    };
  }

  async function shrinkConfigForUrl(config) {
    const shrunk = { ...config, cbg: [...(config.cbg || [])] };

    if (typeof shrunk.img === 'string' && shrunk.img.startsWith('data:image/')) {
      shrunk.img = await recompressImageDataUrl(shrunk.img, 120, 0.45);
    }

    if (shrunk.cbg.length > 0) {
      shrunk.cbg = await Promise.all(
        shrunk.cbg.map((img) => recompressImageDataUrl(img, 32, 0.4))
      );
      shrunk.cbg = shrunk.cbg.slice(0, 3);
    }

    return shrunk;
  }

  function updateLivePreview() {
    const yourName = inputYourName.value.trim() || 'Liam';
    const herName = inputHerName.value.trim() || 'Olivia';
    const question = inputQuestion.value.trim() || 'Do you love me?';
    
    // Find active theme
    const activeThemeOption = document.querySelector('.theme-option.active');
    const selectedTheme = activeThemeOption ? activeThemeOption.dataset.theme : 'rose';
    
    // Update live preview mock properties
    mockSalutation.textContent = `Dear ${herName},`;
    mockQuestion.textContent = question;
    
    // Update preview frame classes
    previewFrame.className = `preview-frame theme-${selectedTheme}`;

    // Update live preview polaroid card image and details
    const activePhotoOption = document.querySelector('.photo-option.active');
    let selectedPhoto = activePhotoOption ? activePhotoOption.dataset.photo : 'heart';
    if (selectedPhoto === 'custom' && customImageBase64) {
      selectedPhoto = customImageBase64;
    }
    
    const selectedFit = document.getElementById('select-image-fit').value;
    renderPolaroidImage('preview-polaroid-image-container', selectedPhoto, selectedFit);
    
    const previewPolaroidCaption = document.querySelector('#preview-polaroid-view .polaroid-caption');
    if (previewPolaroidCaption) {
      previewPolaroidCaption.textContent = `${yourName} & ${herName}, Forever. 📸`;
    }
  }

  async function generateLink() {
    hideGenerateStatus();

    if (!proposalForm.checkValidity()) {
      proposalForm.reportValidity();
      return;
    }

    if (isUploadProcessing) {
      showGenerateStatus('Please wait — your images are still uploading and compressing.', 'warning');
      return;
    }

    const built = await buildCompactConfig();
    if (built.error) {
      showGenerateStatus(built.error, 'error');
      return;
    }

    setGenerateLoading(true);

    try {
      let config = built.config;
      let encoded = await encodeProposalData(config);
      let finalUrl = buildProposalUrl(encoded);

      if (finalUrl.length > MAX_SAFE_URL_LENGTH) {
        showGenerateStatus('Link is large — compressing images further…', 'info');
        config = await shrinkConfigForUrl(config);
        encoded = await encodeProposalData(config);
        finalUrl = buildProposalUrl(encoded);
      }

      if (finalUrl.length > MAX_SAFE_URL_LENGTH) {
        showGenerateStatus(
          'This link is still too long. Try using 1–2 smaller background images, or skip the custom polaroid photo.',
          'error'
        );
        return;
      }

      outputUrl.value = finalUrl;
      resultBox.classList.remove('hidden');
      btnPreview.href = finalUrl;

      const whatsappText = encodeURIComponent(
        `Hey! I made a secret web page just for you, please open it here: ${finalUrl}`
      );
      btnWhatsapp.href = `https://api.whatsapp.com/send?text=${whatsappText}`;

      resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      copyToClipboard();
      showGenerateStatus('Link ready! Copied to clipboard.', 'success');
    } catch (err) {
      console.error('Failed to generate link:', err);
      showGenerateStatus('Something went wrong while creating the link. Try with fewer images.', 'error');
    } finally {
      setGenerateLoading(false);
    }
  }

  function copyToClipboard(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!outputUrl.value) return;

    navigator.clipboard.writeText(outputUrl.value).then(() => {
      const originalText = btnCopy.textContent;
      btnCopy.textContent = 'Copied! ✓';
      btnCopy.style.background = '#4caf50';
      btnCopy.style.color = '#fff';

      setTimeout(() => {
        btnCopy.textContent = originalText;
        btnCopy.style.background = '';
        btnCopy.style.color = '';
      }, 2000);
    }).catch(() => {
      outputUrl.select();
      outputUrl.setSelectionRange(0, 99999);
      try {
        document.execCommand('copy');
        btnCopy.textContent = 'Copied! ✓';
      } catch (err) {
        console.error('Failed to copy link:', err);
      }
    });
  }

  // --- 3. RECIPIENT MODE LOGIC ---
  function setupRecipientView(data) {
    hideAllViews();
    recipientContainer.classList.remove('hidden');
    
    // Apply theme to document body
    document.body.className = `theme-${data.t || 'rose'}`;
    
    // Populate variables
    recipientNamePlch.forEach(el => el.textContent = data.to);
    senderNamePlch.forEach(el => el.textContent = data.from);
    proposalQuestionEl.textContent = data.q;
    
    // For celebration card details
    celebrationMessageEl.textContent = data.m;
    senderNameEl.textContent = data.from;
    
    // Set up music tracks
    const musicTracks = {
      piano: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
      ukulele: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
      lofi: 'https://assets.codepen.co/4358584/An+Hour+of+Lofi+for+Coding.mp3',
      bollywood_love: 'https://archive.org/download/hindinepalisongs/01.%20Tum%20Hi%20Ho%20-%20Aashiqui%202.mp3',
      bollywood_unplugged: 'https://archive.org/download/hindinepalisongs/02.%20Sunn%20Raha%20Hai%20-%20Aashiqui%202.mp3'
    };
    if (data.msc && data.msc !== 'none' && musicTracks[data.msc]) {
      loveMusic.src = musicTracks[data.msc];
    } else if (data.msc === 'none') {
      loveMusic.src = '';
      musicToggle.classList.add('hidden');
    }

    // Set up Date Planner Defaults & Event Listeners
    const dateInput = document.getElementById('input-date-select');
    if (dateInput) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + 2); // Default to 2 days from now
      const defaultDateStr = targetDate.toISOString().split('T')[0];
      dateInput.value = defaultDateStr;
      selectedDate = defaultDateStr;
      
      dateInput.addEventListener('change', (e) => {
        selectedDate = e.target.value;
        updateConfirmationMessage(data.from);
      });
    }

    const optionCards = document.querySelectorAll('.date-option-card');
    optionCards.forEach(card => {
      card.addEventListener('click', () => {
        optionCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        selectedActivity = card.dataset.activity;
        updateConfirmationMessage(data.from);
      });
    });

    function updateConfirmationMessage(senderName) {
      const formattedDate = selectedDate ? new Date(selectedDate).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }) : 'soon';
      const replyMessage = `I said YES! 💍💖 Let's go on a ${selectedActivity} date on ${formattedDate}! Can't wait! ❤️`;
      
      btnReplySuccess.onclick = (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        navigator.clipboard.writeText(replyMessage).then(() => {
          const span = btnReplySuccess.querySelector('span');
          const originalText = span.textContent;
          span.textContent = 'Copied Date Details! ✓';
          btnReplySuccess.style.background = '#4caf50';
          setTimeout(() => {
            span.textContent = originalText;
            btnReplySuccess.style.background = '';
          }, 2000);
        });
      };
      
      const btnReplyWhatsapp = document.getElementById('btn-reply-whatsapp');
      if (btnReplyWhatsapp) {
        const whatsappText = encodeURIComponent(replyMessage);
        btnReplyWhatsapp.href = `https://api.whatsapp.com/send?text=${whatsappText}`;
      }
    }

    // Initialize Default Message
    updateConfirmationMessage(data.from);

    // Render selected Polaroid Card image
    renderPolaroidImage('polaroid-image-container', data.img || 'heart', data.fit || 'cover');
    
    // Update the caption in final polaroid card
    const finalPolaroidCaption = document.querySelector('#celebration-container .polaroid-caption');
    if (finalPolaroidCaption) {
      finalPolaroidCaption.textContent = `${data.from} & ${data.to}, Forever. 📸`;
    }

    // Wax Seal Click Handler to open envelope
    const waxSeal = document.getElementById('wax-seal');
    if (waxSeal) {
      waxSeal.addEventListener('click', (e) => {
        e.stopPropagation(); // Avoid double trigger
        waxSeal.classList.add('broken');
        playMusicSafely();
        setTimeout(() => {
          openEnvelope();
        }, 600);
      });
    } else {
      envelopeClickTarget.addEventListener('click', openEnvelope);
    }
    
    // Attach Escape Logic to "No" Button
    setupNoButtonEscape();
    
    // Attach Yes Button Action
    btnLoveYes.addEventListener('click', triggerCelebration);
    
    // Setup Background Music Controls
    setupMusicControls();
  }

  function openEnvelope() {
    mainEnvelope.classList.add('open');
    
    // Attempt to play music early on user gesture
    playMusicSafely();
    
    // Transition paper slide-out to proposal letter card view
    setTimeout(() => {
      mainEnvelope.classList.add('open-fully');
      envelopeWrapper.style.display = 'none';
      proposalLetter.classList.remove('hidden');
    }, 1200);
  }

  // --- 4. THE ESCAPING "NO" BUTTON ALGORITHM ---
  function setupNoButtonEscape() {
    // 1. Mouse coordinates listener
    window.addEventListener('mousemove', handlePointerProximity);
    window.addEventListener('pointermove', handlePointerProximity);
    
    // 2. Mobile/Touch listener
    btnLoveNo.addEventListener('touchstart', (e) => {
      e.preventDefault(); // Stop click emulation
      moveNoButton();
    });
    
    // 3. Hover listener as backup
    btnLoveNo.addEventListener('mouseover', moveNoButton);
    
    // 4. Keyboard Tab Navigation prevention
    btnLoveNo.addEventListener('focus', (e) => {
      e.preventDefault();
      btnLoveNo.blur();
      moveNoButton();
    });

    // Prevent accidental clicks
    btnLoveNo.addEventListener('click', (e) => {
      e.preventDefault();
      moveNoButton();
    });
  }

  function handlePointerProximity(e) {
    if (proposalLetter.classList.contains('hidden')) return;
    
    const rect = btnLoveNo.getBoundingClientRect();
    
    // Find the center of the "No" button
    const btnCenterX = rect.left + rect.width / 2;
    const btnCenterY = rect.top + rect.height / 2;
    
    // Calculate distance between cursor and button center
    const distanceX = e.clientX - btnCenterX;
    const distanceY = e.clientY - btnCenterY;
    const distance = Math.sqrt(distanceX * distanceX + distanceY * distanceY);
    
    // Distance threshold: if closer than 95px, make it run away!
    if (distance < 95) {
      moveNoButton(e.clientX, e.clientY);
    }
  }

  function moveNoButton(pointerX = null, pointerY = null) {
    // Compute dimensions of viewport and button
    const btnWidth = btnLoveNo.offsetWidth;
    const btnHeight = btnLoveNo.offsetHeight;
    
    const padding = 30; // Avoid borders
    const viewportWidth = window.innerWidth - btnWidth - padding;
    const viewportHeight = window.innerHeight - btnHeight - padding;
    
    let targetX, targetY;
    let attempts = 0;
    
    // Ensure the button is styled as absolute/fixed to jump freely
    if (btnLoveNo.style.position !== 'fixed') {
      btnLoveNo.style.position = 'fixed';
      btnLoveNo.style.zIndex = '999';
      // Make transition snappy
      btnLoveNo.style.transition = 'left 0.2s cubic-bezier(0.19, 1, 0.22, 1), top 0.2s cubic-bezier(0.19, 1, 0.22, 1)';
    }

    // Keep finding new spots until it's far away from pointer coordinates
    do {
      targetX = padding + Math.random() * (viewportWidth - padding);
      targetY = padding + Math.random() * (viewportHeight - padding);
      attempts++;
      
      // If we don't have pointer inputs, just randomize
      if (pointerX === null || pointerY === null) break;
      
      // Calculate distance between candidate coordinate and cursor
      const distToCursor = Math.sqrt(
        Math.pow(targetX + btnWidth/2 - pointerX, 2) + 
        Math.pow(targetY + btnHeight/2 - pointerY, 2)
      );
      
      // We want the new button location to be at least 150px away from the pointer
      if (distToCursor > 180) break;
      
    } while (attempts < 20);

    // Select a random quote (avoiding the same one consecutively)
    let randomQuote;
    do {
      randomQuote = noQuotes[Math.floor(Math.random() * noQuotes.length)];
    } while (randomQuote === btnLoveNo.textContent);
    btnLoveNo.textContent = randomQuote;

    // Apply new position
    btnLoveNo.style.left = `${targetX}px`;
    btnLoveNo.style.top = `${targetY}px`;
    
    // Add extra bounce/shake class to make it feel playful
    btnLoveNo.style.transform = `scale(0.9) rotate(${Math.random() * 20 - 10}deg)`;
    setTimeout(() => {
      btnLoveNo.style.transform = 'scale(1) rotate(0deg)';
    }, 150);
  }

  // --- 5. CANVAS CELEBRATION ENGINE ---
  function triggerCelebration() {
    celebrationActive = true;
    
    // Hide proposal components
    recipientContainer.classList.add('hidden');
    celebrationContainer.classList.remove('hidden');
    
    // Remove pointer move listener to avoid CPU overhead
    window.removeEventListener('mousemove', handlePointerProximity);
    window.removeEventListener('pointermove', handlePointerProximity);
    
    // Canvas sizing
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // Start background music if not playing
    playMusicSafely();
    
    // Initialize heart/confetti particle wave
    createInitialExplosion();
    
    // Start render loop
    renderParticles();
  }

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  class Particle {
    constructor(x, y, isHeart) {
      this.x = x;
      this.y = y;
      this.isHeart = isHeart;
      this.size = Math.random() * 20 + 8;
      
      // Speeds
      this.vx = Math.random() * 10 - 5;
      this.vy = Math.random() * -12 - 5; // Direct upwards velocity
      this.gravity = 0.2;
      this.drag = 0.98;
      
      // Rotation
      this.rotation = Math.random() * Math.PI * 2;
      this.rotationSpeed = Math.random() * 0.1 - 0.05;
      
      // Color
      const hues = [0, 330, 345, 280, 50]; // Reds, Pinks, Magentas, Purples, Gold Confetti
      this.hue = hues[Math.floor(Math.random() * hues.length)];
      this.lightness = Math.random() * 20 + 50;
      this.opacity = 1;
      this.fadeSpeed = Math.random() * 0.015 + 0.005;
    }

    update() {
      this.vx *= this.drag;
      this.vy += this.gravity;
      this.x += this.vx;
      this.y += this.vy;
      
      this.rotation += this.rotationSpeed;
      this.opacity -= this.fadeSpeed;
    }

    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);
      ctx.globalAlpha = this.opacity;
      
      if (this.isHeart) {
        ctx.fillStyle = `hsl(${this.hue}, 100%, ${this.lightness}%)`;
        
        // Custom Bezier Heart path
        ctx.beginPath();
        const size = this.size;
        ctx.moveTo(0, -size / 4);
        ctx.bezierCurveTo(-size / 2, -size, -size, -size / 3, 0, size * 0.8);
        ctx.bezierCurveTo(size, -size / 3, size / 2, -size, 0, -size / 4);
        ctx.closePath();
        ctx.fill();
      } else {
        // Confetti Shape (Rectangles or Circles)
        ctx.fillStyle = `hsl(${this.hue}, 100%, ${this.lightness}%)`;
        if (this.hue === 50) {
          ctx.shadowBlur = 4;
          ctx.shadowColor = 'rgba(255, 215, 0, 0.4)';
        }
        
        ctx.fillRect(-this.size/2, -this.size/2, this.size, this.size/2);
      }
      
      ctx.restore();
    }
  }

  function createInitialExplosion() {
    const emitterX = window.innerWidth / 2;
    const emitterY = window.innerHeight * 0.75;
    
    // Spawn 150 particles (hearts and confetti)
    for (let i = 0; i < 160; i++) {
      const isHeart = Math.random() > 0.45;
      particlesArray.push(new Particle(emitterX, emitterY, isHeart));
    }
  }

  function renderParticles() {
    if (!celebrationActive) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Filter and update particles
    particlesArray = particlesArray.filter(p => p.opacity > 0);
    
    particlesArray.forEach(p => {
      p.update();
      p.draw();
    });
    
    // Gradually emit gentle hearts floating from the bottom edge
    if (Math.random() < 0.12 && particlesArray.length < 250) {
      const randomX = Math.random() * canvas.width;
      const spawnY = canvas.height + 20;
      particlesArray.push(new Particle(randomX, spawnY, true));
    }
    
    animationFrameId = requestAnimationFrame(renderParticles);
  }

  // --- 6. AUDIO CONTROLS LOGIC ---
  function setupMusicControls() {
    musicToggle.classList.remove('hidden');
    
    musicToggle.addEventListener('click', () => {
      const musicOnIcon = musicToggle.querySelector('.music-on-icon');
      const musicOffIcon = musicToggle.querySelector('.music-off-icon');
      
      if (loveMusic.paused) {
        loveMusic.play().then(() => {
          musicOnIcon.classList.remove('hidden');
          musicOffIcon.classList.add('hidden');
        }).catch(err => console.error("Audio playback blocked:", err));
      } else {
        loveMusic.pause();
        musicOnIcon.classList.add('hidden');
        musicOffIcon.classList.remove('hidden');
      }
    });
  }

  function playMusicSafely() {
    // Attempt play
    loveMusic.play().then(() => {
      const musicOnIcon = musicToggle.querySelector('.music-on-icon');
      const musicOffIcon = musicToggle.querySelector('.music-off-icon');
      musicOnIcon.classList.remove('hidden');
      musicOffIcon.classList.add('hidden');
    }).catch(err => {
      console.log("Audio autoplay prevented, waiting for direct user gesture. Details:", err);
    });
  }

  // --- 7. BACKGROUND PARTICLES SYSTEM ---
  function initBackgroundParticles(effectType = 'roses', customBgImages = []) {
    const bgEffects = document.getElementById('bg-effects');
    if (!bgEffects) return;

    // Remove old particle container if any
    const oldContainer = bgEffects.querySelector('.particles-container');
    if (oldContainer) {
      oldContainer.remove();
    }

    // Create a container for particles
    const particlesContainer = document.createElement('div');
    particlesContainer.className = 'particles-container';
    particlesContainer.style.position = 'absolute';
    particlesContainer.style.width = '100%';
    particlesContainer.style.height = '100%';
    particlesContainer.style.top = '0';
    particlesContainer.style.left = '0';
    particlesContainer.style.overflow = 'hidden';
    particlesContainer.style.pointerEvents = 'none';
    particlesContainer.style.zIndex = '1';
    bgEffects.appendChild(particlesContainer);

    let emojis = ['🌹', '🌹', '🌸', '✨'];
    if (effectType === 'hearts') {
      emojis = ['💖', '❤️', '💕', '✨'];
    } else if (effectType === 'stars') {
      emojis = ['✨', '⭐', '🌟', '💫'];
    } else if (effectType === 'balloons') {
      emojis = ['🎈', '🎈', '✨', '💖'];
    }

    const maxParticles = 32;
    const isCustom = (effectType === 'custom' && customBgImages && customBgImages.length > 0);

    for (let i = 0; i < maxParticles; i++) {
      const particle = document.createElement('div');
      particle.className = 'falling-rose'; // Reuse the class for falling animation
      
      const sizeRand = Math.random();
      let size, blurVal, opacityVal, zIndexVal;
      
      if (isCustom) {
        size = 60; // Big uniform size
        blurVal = '0px';
        opacityVal = '0.7'; // High visibility for custom falling images
        zIndexVal = '1';
      } else {
        if (sizeRand < 0.12) {
          // GIANT FOREGROUND
          size = Math.random() * 20 + 55;
          blurVal = '3.5px';
          opacityVal = '0.22';
          zIndexVal = '10';
        } else if (sizeRand > 0.7) {
          // DISTANT TINY BACKGROUND
          size = Math.random() * 5 + 10;
          blurVal = '1px';
          opacityVal = '0.35';
          zIndexVal = '0';
        } else {
          // STANDARD SHARP BACKGROUND
          size = Math.random() * 18 + 16;
          blurVal = '0px';
          opacityVal = '0.55';
          zIndexVal = '1';
        }
      }
      
      if (isCustom) {
        // Render custom image inside particle
        const img = document.createElement('img');
        const rawSrc = customBgImages[Math.floor(Math.random() * customBgImages.length)];
        img.src = sanitizeImageData(rawSrc);
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'cover';
        img.style.borderRadius = '8px'; // Render as rounded square icons
        particle.appendChild(img);
        
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.display = 'flex';
        particle.style.justifyContent = 'center';
        particle.style.alignItems = 'center';
      } else {
        particle.textContent = emojis[Math.floor(Math.random() * emojis.length)];
        particle.style.fontSize = `${size}px`;
      }
      
      particle.style.left = `${Math.random() * 100}%`;
      particle.style.top = `-${Math.random() * 25 + 5}%`;
      
      const duration = Math.random() * 15 + 12;
      const delay = Math.random() * -27;
      
      particle.style.animationDuration = `${duration}s`;
      particle.style.animationDelay = `${delay}s`;
      
      particle.style.filter = blurVal !== '0px' ? `blur(${blurVal})` : '';
      particle.style.opacity = opacityVal;
      particle.style.zIndex = zIndexVal;

      const drift = Math.random() * 140 - 70;
      particle.style.setProperty('--drift', `${drift}px`);

      particlesContainer.appendChild(particle);
    }
  }

  // --- 8. DYNAMIC POLAROID IMAGE RENDERER ---
  function renderPolaroidImage(targetContainerId, imgData, fitMode = 'cover') {
    const container = document.getElementById(targetContainerId);
    if (!container) return;

    // Clear previous dynamic content but preserve sparkles container
    const illustrations = container.querySelectorAll('.love-illustration, .img-custom-polaroid, .svg-preset');
    illustrations.forEach(el => el.remove());

    if (!imgData || imgData === 'heart' || imgData === 'custom') {
      // Render Heart
      const heartDiv = document.createElement('div');
      heartDiv.className = 'love-illustration';
      heartDiv.innerHTML = '<div class="css-heart-3d"></div>';
      container.insertBefore(heartDiv, container.firstChild);
    } else if (imgData === 'rose') {
      // Render Rose SVG
      const roseSvg = `
        <svg viewBox="0 0 100 100" class="svg-preset rose-svg" style="animation: floatIllustration 3s infinite alternate ease-in-out;">
          <path d="M 50 50 Q 48 75 45 90" fill="none" stroke="#2e7d32" stroke-width="4" stroke-linecap="round"/>
          <path d="M 47 70 Q 30 65 38 55 Q 48 60 48 70 Z" fill="#4caf50" stroke="#2e7d32" stroke-width="1.5"/>
          <path d="M 49 78 Q 66 76 60 64 Q 50 67 49 78 Z" fill="#4caf50" stroke="#2e7d32" stroke-width="1.5"/>
          <path d="M 35 45 C 32 30, 42 22, 50 32 C 58 22, 68 30, 65 45 C 62 60, 38 60, 35 45 Z" fill="#e91e63" stroke="#c2185b" stroke-width="1.5"/>
          <path d="M 40 42 C 40 32, 45 28, 50 34 C 55 28, 60 32, 60 42 C 60 50, 40 50, 40 42 Z" fill="#ff4081" stroke="#c2185b" stroke-width="1"/>
          <path d="M 46 38 Q 50 32 54 38 Q 50 44 46 38 Z" fill="#ff8a80"/>
        </svg>
      `;
      container.insertAdjacentHTML('afterbegin', roseSvg);
    } else if (imgData === 'teddy') {
      // Render Teddy Bear SVG
      const teddySvg = `
        <svg viewBox="0 0 100 100" class="svg-preset teddy-svg" style="animation: floatIllustration 3s infinite alternate ease-in-out;">
          <circle cx="32" cy="32" r="10" fill="#a1887f" stroke="#8d6e63" stroke-width="2"/>
          <circle cx="32" cy="32" r="5" fill="#d7ccc8"/>
          <circle cx="68" cy="32" r="10" fill="#a1887f" stroke="#8d6e63" stroke-width="2"/>
          <circle cx="68" cy="32" r="5" fill="#d7ccc8"/>
          <circle cx="50" cy="65" r="22" fill="#a1887f" stroke="#8d6e63" stroke-width="2"/>
          <circle cx="50" cy="45" r="20" fill="#a1887f" stroke="#8d6e63" stroke-width="2"/>
          <ellipse cx="50" cy="48" rx="7" ry="5" fill="#d7ccc8"/>
          <polygon points="48,46 52,46 50,49" fill="#3e2723"/>
          <circle cx="43" cy="40" r="2.5" fill="#3e2723"/>
          <circle cx="57" cy="40" r="2.5" fill="#3e2723"/>
          <path d="M 50 54 Q 38 42 38 54 Q 38 68 50 78 Q 62 68 62 54 Q 62 42 50 54 Z" fill="#e53935" stroke="#b71c1c" stroke-width="1"/>
        </svg>
      `;
      container.insertAdjacentHTML('afterbegin', teddySvg);
    } else if (imgData === 'ring') {
      // Render Ring SVG
      const ringSvg = `
        <svg viewBox="0 0 100 100" class="svg-preset ring-svg" style="animation: floatIllustration 3s infinite alternate ease-in-out;">
          <circle cx="50" cy="58" r="20" fill="none" stroke="#ffd700" stroke-width="5" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.15))"/>
          <path d="M 45 38 L 50 43 L 55 38 Z" fill="#ffd700"/>
          <polygon points="50,22 62,32 50,42 38,32" fill="#e0f7fa" stroke="#00acc1" stroke-width="1.5"/>
          <polygon points="50,22 55,32 50,42 45,32" fill="#ffffff" opacity="0.6"/>
        </svg>
      `;
      container.insertAdjacentHTML('afterbegin', ringSvg);
    } else if (imgData.startsWith('data:image/')) {
      const sanitizedImgData = sanitizeImageData(imgData);
      if (fitMode === 'contain') {
        // Centered graphic inside love-illustration wrapper (fits exactly like heart/screenshot presets)
        const wrapperDiv = document.createElement('div');
        wrapperDiv.className = 'love-illustration';
        
        const imgEl = document.createElement('img');
        imgEl.src = sanitizedImgData;
        imgEl.style.width = '112px';
        imgEl.style.height = '112px';
        imgEl.style.objectFit = 'contain';
        imgEl.style.animation = 'floatIllustration 3s infinite alternate ease-in-out';
        
        wrapperDiv.appendChild(imgEl);
        container.insertBefore(wrapperDiv, container.firstChild);
      } else {
        // Full bleed photo (fills the entire Polaroid image slot)
        const imgEl = document.createElement('img');
        imgEl.className = 'img-custom-polaroid';
        imgEl.src = sanitizedImgData;
        imgEl.style.width = '100%';
        imgEl.style.height = '100%';
        imgEl.style.objectFit = 'cover';
        imgEl.style.borderRadius = '8px';
        imgEl.style.animation = 'floatIllustration 3s infinite alternate ease-in-out';
        container.insertBefore(imgEl, container.firstChild);
      }
    }
  }

  // --- 9. CLIENT RESIZE & COMPRESS CUSTOM UPLOADS ---
  function handleCustomImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showGenerateStatus('Please choose a valid image file (JPG, PNG, etc.).', 'error');
      return;
    }

    isUploadProcessing = true;
    const statusText = document.getElementById('upload-status-text');
    if (statusText) statusText.textContent = 'Processing…';

    const reader = new FileReader();
    reader.onload = function(event) {
      const img = new Image();
      img.onload = function() {
        const maxDim = 140;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }

        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(img, 0, 0, width, height);

        customImageBase64 = tempCanvas.toDataURL('image/jpeg', 0.55);

        const previewThumb = document.getElementById('custom-image-preview-thumbnail');
        if (statusText) statusText.textContent = file.name;
        if (previewThumb) {
          previewThumb.style.backgroundImage = `url(${customImageBase64})`;
          previewThumb.classList.remove('hidden');
        }

        isUploadProcessing = false;
        hideGenerateStatus();
        updateLivePreview();
      };
      img.onerror = () => {
        isUploadProcessing = false;
        if (statusText) statusText.textContent = 'Upload failed';
        showGenerateStatus('Could not read that image. Try a different file.', 'error');
      };
      img.src = event.target.result;
    };
    reader.onerror = () => {
      isUploadProcessing = false;
      showGenerateStatus('Could not read that file. Try again.', 'error');
    };
    reader.readAsDataURL(file);
  }

  // --- 10. MULTIPLE CUSTOM BACKGROUND IMAGES UPLOAD SYSTEM ---
  function handleCustomBgUpload(e) {
    const files = Array.from(e.target.files).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      showGenerateStatus('Please choose valid image files for the background.', 'error');
      return;
    }

    const filesToProcess = files.slice(0, MAX_BG_IMAGES);
    customBgImagesBase64 = [];
    isUploadProcessing = true;

    const statusText = document.getElementById('upload-bg-status-text');
    const previewsContainer = document.getElementById('custom-bg-previews-container');
    if (previewsContainer) previewsContainer.innerHTML = '';
    if (statusText) statusText.textContent = `Processing 0/${filesToProcess.length}…`;

    let processedCount = 0;
    let failedCount = 0;

    filesToProcess.forEach((file) => {
      const reader = new FileReader();
      reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
          const targetDim = 36;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            height = Math.round((height * targetDim) / width);
            width = targetDim;
          } else {
            width = Math.round((width * targetDim) / height);
            height = targetDim;
          }

          const canvasEl = document.createElement('canvas');
          canvasEl.width = width;
          canvasEl.height = height;
          const ctx2 = canvasEl.getContext('2d');
          ctx2.drawImage(img, 0, 0, width, height);

          const base64 = canvasEl.toDataURL('image/jpeg', 0.5);
          customBgImagesBase64.push(base64);

          if (previewsContainer) {
            const thumb = document.createElement('div');
            thumb.className = 'custom-bg-thumbnail';
            thumb.style.backgroundImage = `url(${base64})`;
            thumb.title = file.name;
            previewsContainer.appendChild(thumb);
          }

          processedCount++;
          if (statusText) statusText.textContent = `Processing ${processedCount}/${filesToProcess.length}…`;

          if (processedCount + failedCount === filesToProcess.length) {
            isUploadProcessing = false;
            if (statusText) {
              statusText.textContent =
                failedCount > 0
                  ? `${customBgImagesBase64.length} ready (${failedCount} failed)`
                  : `${customBgImagesBase64.length} background file(s) ready`;
            }
            if (customBgImagesBase64.length > 0) {
              initBackgroundParticles('custom', customBgImagesBase64);
              updateLivePreview();
              hideGenerateStatus();
            } else {
              showGenerateStatus('No background images could be processed. Try different files.', 'error');
            }
          }
        };
        img.onerror = () => {
          failedCount++;
          if (statusText) statusText.textContent = `Processing ${processedCount + failedCount}/${filesToProcess.length}…`;
          if (processedCount + failedCount === filesToProcess.length) {
            isUploadProcessing = false;
            if (statusText) {
              statusText.textContent =
                customBgImagesBase64.length > 0
                  ? `${customBgImagesBase64.length} ready (${failedCount} failed)`
                  : 'Upload failed';
            }
            if (customBgImagesBase64.length === 0) {
              showGenerateStatus('No background images could be processed. Try different files.', 'error');
            }
          }
        };
        img.src = event.target.result;
      };
      reader.onerror = () => {
        failedCount++;
        if (statusText) statusText.textContent = `Processing ${processedCount + failedCount}/${filesToProcess.length}…`;
        if (processedCount + failedCount === filesToProcess.length) {
          isUploadProcessing = false;
          if (customBgImagesBase64.length === 0) {
            showGenerateStatus('Could not read one or more files. Try again.', 'error');
          }
        }
      };
      reader.readAsDataURL(file);
    });
  }

  // Run initial router check
  init();
});
