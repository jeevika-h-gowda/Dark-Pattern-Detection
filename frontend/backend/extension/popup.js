const scanButton = document.getElementById("scanButton");
const clearButton = document.getElementById("clearButton");
const dashboardButton = document.getElementById("dashboardButton");
const statusText = document.getElementById("status");
const resultsSection = document.getElementById("results");
const scoreElement = document.getElementById("score");
const riskLevelElement = document.getElementById("riskLevel");
const summaryElement = document.getElementById("summary");
const patternsContainer = document.getElementById("patterns");
const gaugeProgress = document.getElementById("gaugeProgress");

// ==================================================
// SCAN PAGE (injected into the web page)
// ==================================================

function scanPage(showHighlights = true) {

    const categories = [
        { name: "Urgency / Scarcity", weight: 25 },
        { name: "Preselected Options", weight: 20 },
        { name: "Confirmshaming", weight: 20 },
        { name: "Hidden Costs", weight: 20 },
        { name: "Disguised Ads", weight: 15 }
    ];

    const patterns = categories.map(c => ({
        name: c.name,
        count: 0,
        examples: []
    }));

    const signals = new Map();

    const text = el =>
        (el?.innerText || el?.textContent || "")
            .replace(/\s+/g, " ")
            .trim();

    const visible = el => {

        if (!el || !el.isConnected) return false;

        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();

        return s.display !== "none" &&
            s.visibility !== "hidden" &&
            Number(s.opacity) !== 0 &&
            r.width > 0 &&
            r.height > 0;
    };

    const allowed = el =>
        visible(el) &&
        !el.closest(
            "script,style,noscript,svg,nav,footer,[hidden],[aria-hidden='true']"
        );

    // Climb to the nearest allowed (visible) ancestor.
    // Needed because sites like Amazon hide the real <input>
    // (opacity 0 / zero size) and draw a custom checkbox.

    function firstAllowed(el, levels = 5) {

        let n = el;

        for (let i = 0; i < levels && n && n !== document.body; i++) {

            if (allowed(n)) return n;

            n = n.parentElement;
        }

        return null;
    }

    // ==================================================
    // WEBSITE IDENTIFICATION
    // ==================================================

    const isBookMyShow =
        /(^|\.)bookmyshow\.com$/i.test(location.hostname);

    const isMakeMyTrip =
        /(^|\.)makemytrip\.com$/i.test(location.hostname);

    const isMakeMyTripHotel =
        isMakeMyTrip &&
        /\/hotels\//i.test(location.pathname);

    const isSwiggy =
        /(^|\.)swiggy\.com$/i.test(location.hostname);

    const isAmazon =
        /(^|\.)amazon\.(com|in|co\.uk|ca|de|fr|it|es|co\.jp|com\.au)$/i
            .test(location.hostname);

    const isAmazonProduct =
        isAmazon &&
        /\/(dp|gp\/product)\//i.test(location.pathname);

    // ==================================================
    // CLEAR OLD HIGHLIGHTS
    // ==================================================

    const HL_PROPS = [
        "outline",
        "outline-offset",
        "box-shadow",
        "background-color"
    ];

    function clearOld(keep = null) {

        document.querySelectorAll("[data-darkscan]").forEach(el => {

            // Elements that are highlighted again by this scan keep their
            // red mark, so it no longer blinks off and on.
            if (keep && keep.has(el)) return;

            let old = {};

            try {
                old = JSON.parse(el.dataset.darkscanOld || "{}");
            } catch (e) {
                old = {};
            }

            HL_PROPS.forEach(prop => {

                const saved = old[prop] || ["", ""];

                el.style.setProperty(prop, saved[0], saved[1]);
            });

            delete el.dataset.darkscan;
            delete el.dataset.darkscanOld;
        });
    }

    // ==================================================
    // HIGHLIGHT ELEMENTS
    // ==================================================

    // Pick a visible element to paint. Skips display:contents,
    // zero-size and hidden elements.

    function highlightTarget(el) {

        let n = el;

        for (let i = 0; i < 6 && n && n !== document.body; i++) {

            const s = getComputedStyle(n);
            const r = n.getBoundingClientRect();

            if (
                s.display !== "contents" &&
                s.display !== "none" &&
                s.visibility !== "hidden" &&
                r.width >= 12 &&
                r.height >= 12
            ) {
                return n;
            }

            n = n.parentElement;
        }

        return null;
    }

    function highlight(el) {

        if (!el || !el.isConnected) return false;

        if (!el.dataset.darkscan) {

            const old = {};

            HL_PROPS.forEach(prop => {

                old[prop] = [
                    el.style.getPropertyValue(prop),
                    el.style.getPropertyPriority(prop)
                ];
            });

            el.dataset.darkscanOld = JSON.stringify(old);
        }

        el.dataset.darkscan = "1";

        // Outline is drawn INSIDE the element (negative offset) and
        // backed by an inset box-shadow, so parents with
        // overflow:hidden cannot clip the red mark.

        el.style.setProperty("outline", "3px solid #dc2626", "important");
        el.style.setProperty("outline-offset", "-3px", "important");
        el.style.setProperty(
            "box-shadow",
            "inset 0 0 0 3px #dc2626",
            "important"
        );
        el.style.setProperty("background-color", "#fee2e2", "important");

        return true;
    }

    const elements = [
        ...document.querySelectorAll(
            "p,span,div,li,button,label,strong,small,a,h1,h2,h3,h4,b,em,summary,legend,[role='button'],[role='checkbox'],[role='radio']"
        )
    ];

    function directText(el) {

        return [...el.childNodes]
            .filter(n => n.nodeType === Node.TEXT_NODE)
            .map(n => n.textContent)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function scanText(el, max = 350) {

        if (!allowed(el)) return "";

        const t = directText(el) ||
            (el.children.length === 0 ? text(el) : "");

        return t.length <= max ? t : "";
    }

    // ==================================================
    // ADD DETECTION SIGNAL
    // ==================================================

    function add(index, el, evidence, type, key) {

        if (!allowed(el)) return;

        const clean = evidence
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 180);

        if (!clean) return;

        const id = index + "|" +
            (key || clean.toLowerCase());

        if (!signals.has(id)) {

            signals.set(id, {
                index,
                evidence: clean,
                elements: [el]
            });

        } else {

            signals.get(id).elements.push(el);
        }
    }

    // ==================================================
    // 1. URGENCY / SCARCITY
    // ==================================================

    const urgency = [
        /\border\s+within\b.{0,100}/i,
        /\b(countdown|ends in|ending in|expires in|offer ends in|deal ends in)\b.{0,100}/i,
        /\b\d+\s*(minutes?|mins?|hours?|hrs?).{0,30}(left|remaining)\b/i,
        /\blimited[- ]time\s+(deal|offer|sale)\b/i,
        /\b(flash sale|last chance to (buy|order|book|save))\b/i,
        /\bhurry\s*[,!]?\s*(up)?\b/i,
        /\bact now\b/i,
        /\bwhile stocks last\b/i,
        /\bonly\s+\d+\s+(items?|units?|pieces?|products?|tickets?|seats?)\s+(left|remaining)\b/i,
        /\bonly\s+\d+\s+left\b/i,
        /\bonly a few left\b/i,
        /\blimited stock\b/i,
        /\balmost sold out\b/i,
        /\bselling fast\b/i,
        /\bhigh demand\b/i,
        /\bprices? (go|will go) up soon\b/i
    ];

    elements.forEach(el => {

        const t = scanText(el);

        if (!t) return;

        urgency.forEach((r, i) => {

            const m = t.match(r);

            if (m) {

                add(
                    0,
                    el,
                    m[0],
                    "urgency",
                    "urgency-" + i + "-" + m[0].toLowerCase()
                );
            }
        });
    });

    // ==================================================
    // MAKEMYTRIP HOTEL - BROADER VISIBLE TEXT SCAN
    // ==================================================

    if (isMakeMyTripHotel) {

        function scanVisibleTextNodes(callback) {

            const walker = document.createTreeWalker(
                document.body,
                NodeFilter.SHOW_TEXT
            );

            let node;

            while ((node = walker.nextNode())) {

                const value = node.textContent
                    .replace(/\s+/g, " ")
                    .trim();

                if (!value || value.length > 350) continue;

                const parent = node.parentElement;

                if (!parent || !allowed(parent)) continue;

                if (parent.closest("script,style,noscript,svg,nav,footer")) continue;

                callback(parent, value);
            }
        }

        const hotelUrgency = [
            /\bonly\s+\d+\s+rooms?\s+(left|remaining)\b/i,
            /\bonly\s+one\s+room\s+(left|remaining)\b/i,
            /\b(last|final)\s+room\s+(available|left|remaining)\b/i,
            /\brooms?\s+(are\s+)?selling\s+fast\b/i,
            /\brooms?\s+almost\s+sold\s+out\b/i,
            /\bhigh\s+demand\s+for\s+this\s+(hotel|property|room)\b/i,
            /\b\d+\s+(people|users|guests)\s+(are\s+)?(viewing|looking at)\s+this\s+(hotel|property|room)\b/i
        ];

        scanVisibleTextNodes((el, value) => {

            hotelUrgency.forEach((r, i) => {

                const m = value.match(r);

                if (m) {

                    add(
                        0,
                        el,
                        "Hotel booking urgency: " + m[0],
                        "hotel-urgency",
                        "mmt-urgency-" + i + "-" + m[0].toLowerCase()
                    );
                }
            });
        });

        // PRESELECTED HOTEL ADD-ONS

        const hotelUpsell =
            /\b(insurance|travel insurance|protection plan|zero cancellation|cancellation protection|breakfast|meal plan|airport transfer|early check[- ]?in|late check[- ]?out|room upgrade|dinner|lunch|spa|parking|wifi|wi-fi|membership|paid add-on)\b/i;

        function checkHotelOption(control) {

            const base = firstAllowed(control);

            if (!base) return;

            let label =
                control.labels?.[0] ||
                control.closest("label") ||
                base;

            if (!allowed(label)) label = base;

            const labelText = text(label);

            if (!hotelUpsell.test(labelText)) return;

            add(
                1,
                label,
                "Preselected hotel add-on: " + labelText,
                "hotel-selected",
                "mmt-addon-" + labelText.toLowerCase()
            );
        }

        document.querySelectorAll(
            'input[type="checkbox"]:checked'
        ).forEach(checkHotelOption);

        document.querySelectorAll(
            [
                '[role="checkbox"][aria-checked="true"]',
                '[role="radio"][aria-checked="true"]',
                '[aria-pressed="true"]',
                '[data-state="checked"]',
                '[data-state="on"]'
            ].join(",")
        ).forEach(checkHotelOption);

        // HOTEL HIDDEN COSTS

        const hotelHiddenCost = [
            /\badditional\s+(hotel\s+)?charges?\s+(may\s+)?apply\b/i,
            /\bmandatory\s+(hotel\s+)?charges?\b/i,
            /\bcharges?\s+payable\s+at\s+(the\s+)?(hotel|property)\b/i,
            /\bpayable\s+at\s+(the\s+)?(hotel|property)\b/i,
            /\bpay\s+at\s+(the\s+)?(hotel|property)\b/i,
            /\bnot\s+included\s+in\s+(the\s+)?(room\s+)?price\b/i,
            /\b(excluding|excludes?)\s+(applicable\s+)?(taxes|fees|gst)\b/i,
            /\btaxes?\s+(and|&)\s+fees?\s+(will\s+be\s+)?(added|charged|payable)\b/i,
            /\bextra\s+taxes?\s+(apply|payable)\b/i,
            /\badditional\s+taxes?\s+(apply|payable)\b/i,
            /\bpayable\s+separately\b/i,
            /\bcollected\s+directly\s+at\s+(the\s+)?(hotel|property)\b/i,
            /\bnot\s+part\s+of\s+the\s+displayed\s+price\b/i,
            /\bfee\s+will\s+be\s+added\s+at\s+checkout\b/i,
            /\badditional\s+fee\s+at\s+checkout\b/i
        ];

        scanVisibleTextNodes((el, value) => {

            hotelHiddenCost.forEach((r, i) => {

                const m = value.match(r);

                if (m) {

                    add(
                        3,
                        el,
                        "Potential additional hotel charge: " + m[0],
                        "hotel-hidden-cost",
                        "mmt-hidden-cost-" + i + "-" + m[0].toLowerCase()
                    );
                }
            });
        });

        // HOTEL CHECKOUT PRICE CLUES

        const checkoutFeeWords = [
            /\bproperty\s+fee\s+not\s+included\b/i,
            /\bmandatory\s+fee\s+not\s+included\b/i,
            /\bextra\s+amount\s+payable\s+at\s+property\b/i,
            /\badditional\s+amount\s+payable\s+at\s+hotel\b/i,
            /\bcharges?\s+collected\s+at\s+property\b/i
        ];

        scanVisibleTextNodes((el, value) => {

            checkoutFeeWords.forEach((r, i) => {

                const m = value.match(r);

                if (m) {

                    add(
                        3,
                        el,
                        "Hotel checkout charge: " + m[0],
                        "hotel-checkout-fee",
                        "mmt-checkout-fee-" + i + "-" + m[0].toLowerCase()
                    );
                }
            });
        });
    }

    // ==================================================
    // MAKEMYTRIP HOTEL REVIEW PAGE ADDITIONS
    // ==================================================

    if (isMakeMyTripHotel) {

        function mmtTextNodes(callback) {

            const walker = document.createTreeWalker(
                document.body,
                NodeFilter.SHOW_TEXT
            );

            let node;

            while ((node = walker.nextNode())) {

                const value = node.textContent
                    .replace(/\s+/g, " ")
                    .trim();

                if (!value || value.length > 350) continue;

                const parent = node.parentElement;

                if (!parent || !allowed(parent)) continue;

                callback(parent, value);
            }
        }

        const mmtRules = [

            [3, "Charge collected at hotel, outside booking total",
                /\bprice\s+at\s+(the\s+)?(hotel|property)\b.{0,80}/i],

            [3, "Downplayed add-on cost",
                /\b(paying\s+)?marginal(ly)?\s+extra\b/i],

            [3, "Downplayed add-on cost",
                /\b(for\s+)?(just|only)\s+(₹|rs\.?|inr)\s*[\d,]+/i],

            [0, "Payment deadline pressure",
                /\bpay\s+before\s+\d{1,2}\s+[a-z]{3,9}.{0,80}/i],

            [0, "Payment deadline pressure",
                /\bto\s+avoid\s+auto[- ]?cancell?ation\b/i]
        ];

        mmtTextNodes((el, value) => {

            mmtRules.some(([index, label, regex]) => {

                const m = value.match(regex);

                if (!m) return false;

                add(
                    index,
                    el,
                    label + ": " + m[0],
                    "mmt-review",
                    "mmt-review-" + label + "-" + m[0].toLowerCase()
                );

                return true;
            });
        });

        // PRESELECTED ADD-ONS INSIDE ADD-ONS SECTION

        const mmtAddon =
            /\b(travel\s+insurance|insurance|protection|zero\s+cancellation|cancellation\s+(cover|protection)|early\s+check[- ]?in|late\s+check[- ]?out|airport\s+transfer|meal|breakfast|donat\w*|upgrade|assurance)\b/i;

        const mmtOn = /(^|[\s_-])(checked|selected)($|[\s_-])/i;

        const addonHeads = [
            ...document.querySelectorAll("h1,h2,h3,h4,h5,div,span,p")
        ].filter(el =>
            allowed(el) && /^add-?ons?$/i.test(directText(el))
        );

        addonHeads.forEach(head => {

            let box = head;
            let section = null;

            for (let i = 0; i < 8 && box.parentElement; i++) {

                box = box.parentElement;

                const t = text(box);

                if (t.length > 1500) break;

                if (mmtAddon.test(t)) section = box;
            }

            if (!section) return;

            const picked = [
                ...section.querySelectorAll(
                    [
                        'input[type="checkbox"]:checked',
                        '[role="checkbox"][aria-checked="true"]',
                        '[aria-pressed="true"]',
                        '[data-state="checked"]'
                    ].join(",")
                )
            ];

            section.querySelectorAll("*").forEach(el => {

                const cls =
                    typeof el.className === "string" ? el.className : "";

                if (cls && mmtOn.test(cls)) picked.push(el);
            });

            picked.forEach(control => {

                let card = control;
                let label = "";

                for (let i = 0; i < 5 && card; i++, card = card.parentElement) {

                    if (card === section) break;

                    const t = text(card);

                    if (t.length >= 8 && t.length <= 300 && mmtAddon.test(t)) {

                        label = t;
                        break;
                    }
                }

                if (!label) return;

                add(
                    1,
                    card,
                    "Preselected hotel add-on: " + label,
                    "hotel-selected",
                    "mmt-addon-" + label.toLowerCase()
                );
            });
        });
    }

    // ==================================================
    // 2. PRESELECTED OPTIONS - GENERAL (EXPANDED)
    // ==================================================

    const upsell =
        /\b(brand[- ]managed\s+installation|installation\s+(service|plan|support)?|setup\s+service|device\s+setup|assembly\s+service|extended\s+warranty|warranty|insurance|accidental\s+damage|screen\s+protection|protection\s+(plan|cover|package)|replacement\s+plan|extended\s+cover|care\s+plan|service\s+plan|support\s+plan|damage\s+protection|theft\s+protection|donation|charity|subscription|recurring\s+payment|auto[- ]?renew\w*|premium\s+(service|membership|plan|delivery)|membership|newsletter|gift\s*wrap|gift\s*packaging|packaging\s+upgrade|paid\s+delivery|priority\s+delivery|express\s+delivery|delivery\s+upgrade|installation|upgrade|add[- ]?on|extra\s+(service|cover|protection|support|warranty|feature)|tip|gratuity|feeding\s+india|round[- ]?up\s+donation|carbon\s+offset|extended\s+return|return\s+protection|travel\s+insurance|zero\s+cancellation|cancellation\s+protection|airport\s+transfer|early\s+check[- ]?in|late\s+check[- ]?out|meal\s+plan|breakfast\s+add[- ]?on)\b/i;

    const selectedControlSelector = [
        'input[type="checkbox"]:checked',
        'input[type="radio"]:checked',
        '[role="checkbox"][aria-checked="true"]',
        '[role="radio"][aria-checked="true"]',
        '[role="switch"][aria-checked="true"]',
        '[aria-pressed="true"]',
        '[aria-selected="true"]',
        '[data-state="checked"]',
        '[data-state="on"]',
        '[data-checked="true"]',
        '[data-selected="true"]'
    ].join(",");

    const selectedStateText =
        /^(added|already added|added to (your )?(cart|basket|order)|selected|already selected|opted in|enabled|activated|active|chosen|applied|included|remove|remove option|remove item|added successfully)(\s*[✓✔])?$/i;

    const selectedClass =
        /(^|[\s_-])(is-)?(checked|selected|added|opted-in|enabled)([\s_-]|$)/i;

    // Product titles / bundle rows such as
    // "This item: Glen Hood ... | Auto Clean | ..." or "+ Glen 4 Burner ..."
    // are the main product, not an add-on option.

    function looksLikeProductTitle(t) {

        return (t.match(/\|/g) || []).length >= 3 ||
            /^(this item\s*:|\+\s)/i.test(t) ||
            // "Without Extended Warranty", "No thanks" etc. = declining, not an add-on
            /\bwithout\b|\bno\s+(thanks|warranty|protection|insurance|plan)\b/i.test(t);
    }

    // Colour / size / style swatches and the quantity dropdown are
    // product choices, never add-on options.

    const variantArea =
        '#twister,#twister_feature_div,#twister-plus-inline-twister,[id^="inline-twister"],[id^="tp-inline-twister"],[id^="variation_"],[class*="twister"],#quantity,#quantityRow,[id*="quantity" i],select';

    const inVariant = el => !!el?.closest?.(variantArea);

    function hasSelectedState(el) {

        if (!el) return false;

        // Explicit HTML / accessibility state.

        if (
            el.matches?.(selectedControlSelector)
        ) {
            return true;
        }

        // A card whose checkboxes / radios are all empty is NOT pre-selected.

        const boxes = [
            ...el.querySelectorAll(
                'input[type="checkbox"],input[type="radio"],[role="checkbox"],[role="radio"]'
            )
        ].filter(b => !inVariant(b));

        if (
            boxes.length &&
            !boxes.some(b => b.matches(selectedControlSelector))
        ) {
            return false;
        }

        // Explicit selected-state attributes.

        const state = [
            el.getAttribute("aria-checked"),
            el.getAttribute("aria-pressed"),
            el.getAttribute("aria-selected"),
            el.getAttribute("data-state"),
            el.getAttribute("data-checked"),
            el.getAttribute("data-selected")
        ].filter(Boolean).join(" ").toLowerCase();

        if (
            /\b(true|checked|selected|on)\b/.test(state)
        ) {
            return true;
        }

        // Explicit selected-state class names.
        // Generic "active" classes are intentionally excluded.

        const cls =
            typeof el.className === "string"
                ? el.className
                : "";

        if (cls && selectedClass.test(cls)) {
            return true;
        }

        // Visible state text such as "Added" or "Selected".

        const ownText = directText(el);

        if (
            ownText &&
            selectedStateText.test(ownText)
        ) {
            return true;
        }

        const ownLabel = [
            el.getAttribute("aria-label"),
            el.getAttribute("title")
        ].filter(Boolean).join(" ").trim();

        if (
            ownLabel &&
            selectedStateText.test(ownLabel)
        ) {
            return true;
        }

        // Check for a selected control or a visible state
        // indicator inside the option card.
        // (Native checked inputs are accepted even when hidden,
        // because custom checkboxes hide the real input.)

        const descendants = el.querySelectorAll(
            [
                selectedControlSelector,
                "button",
                "[role='button']",
                "[aria-label]",
                "[title]",
                "[data-state]",
                "[data-checked]",
                "[data-selected]",
                "[class]"
            ].join(",")
        );

        for (const child of descendants) {

            if (inVariant(child)) continue;

            if (
                child.matches?.(selectedControlSelector)
            ) {
                return true;
            }

            if (!visible(child)) continue;

            const childState = [
                child.getAttribute("aria-checked"),
                child.getAttribute("aria-pressed"),
                child.getAttribute("aria-selected"),
                child.getAttribute("data-state"),
                child.getAttribute("data-checked"),
                child.getAttribute("data-selected")
            ].filter(Boolean).join(" ").toLowerCase();

            if (
                /\b(true|checked|selected|on)\b/.test(childState)
            ) {
                return true;
            }

            const childClass =
                typeof child.className === "string"
                    ? child.className
                    : "";

            if (
                childClass &&
                selectedClass.test(childClass)
            ) {
                return true;
            }

            const childText = directText(child);

            if (
                childText &&
                selectedStateText.test(childText)
            ) {
                return true;
            }

            const childLabel = [
                child.getAttribute("aria-label"),
                child.getAttribute("title")
            ].filter(Boolean).join(" ").trim();

            if (
                childLabel &&
                selectedStateText.test(childLabel)
            ) {
                return true;
            }
        }

        return false;
    }

    function findPreselectedOptionCard(start, strictState = false) {

        if (inVariant(start)) return null;

        let card = start;

        for (let i = 0; i < 8 && card; i++) {

            if (
                card === document.body ||
                card === document.documentElement
            ) {
                break;
            }

            if (!allowed(card)) {
                card = card.parentElement;
                continue;
            }

            const cardText = text(card);

            // Avoid treating large page sections as one option,
            // and skip main-product / bundle title rows.

            if (
                cardText.length >= 8 &&
                cardText.length <= 300 &&
                upsell.test(cardText) &&
                !looksLikeProductTitle(cardText)
            ) {

                if (
                    strictState ||
                    hasSelectedState(card)
                ) {
                    return card;
                }
            }

            card = card.parentElement;
        }

        return null;
    }

    function detectPreselectedOption(start, strictState = false) {

        // Hidden native inputs (opacity 0) are replaced by
        // their nearest visible ancestor.

        const base = firstAllowed(start);

        if (!base) return;

        const card = findPreselectedOptionCard(
            base,
            strictState
        );

        if (!card) return;

        const optionText = text(card)
            .replace(/\s+/g, " ")
            .trim();

        if (!optionText || !upsell.test(optionText)) return;

        // Use the option text as the deduplication key.
        // Nested / repeated hits on the same option are also
        // merged again before counting (see final stage).

        const key = "preselected-option-" +
            optionText.toLowerCase().slice(0, 250);

        add(
            1,
            card,
            "Preselected option: " + optionText,
            "selected",
            key
        );
    }

    // A. Native checked checkboxes and radio buttons.

    document.querySelectorAll(
        [
            'input[type="checkbox"]:checked',
            'input[type="radio"]:checked'
        ].join(",")
    ).forEach(control => {

        detectPreselectedOption(control, true);

        if (control.labels?.length) {

            control.labels.forEach(label => {
                detectPreselectedOption(label, true);
            });
        }
    });

    // B. Custom checkbox, radio, switch and toggle controls.

    document.querySelectorAll(
        selectedControlSelector
    ).forEach(control => {

        detectPreselectedOption(control, true);
    });

    // C. Buttons that visibly say Added, Selected, Applied, etc.

    document.querySelectorAll(
        "button,[role='button'],[aria-label],[title]"
    ).forEach(el => {

        if (!allowed(el)) return;

        const ownText = directText(el);

        const label = [
            el.getAttribute("aria-label"),
            el.getAttribute("title")
        ].filter(Boolean).join(" ").trim();

        const stateFound =
            (ownText && selectedStateText.test(ownText)) ||
            (label && selectedStateText.test(label));

        if (stateFound) {
            detectPreselectedOption(el, false);
        }
    });

    // D. Selected / checked / added CSS states.

    document.querySelectorAll("[class]").forEach(el => {

        if (!allowed(el)) return;

        const cls =
            typeof el.className === "string"
                ? el.className
                : "";

        if (cls && selectedClass.test(cls)) {
            detectPreselectedOption(el, false);
        }
    });

    // E. Catch visible selected-state labels that are not buttons.

    elements.forEach(el => {

        if (!allowed(el)) return;

        const ownText = directText(el);

        if (
            ownText &&
            selectedStateText.test(ownText)
        ) {
            detectPreselectedOption(el, false);
        }
    });

    // ==================================================
    // 3. CONFIRMSHAMING
    // ==================================================

    const shame = [
        /no thanks,?\s*i (don't|do not) want/i,
        /i don't want to save/i,
        /i prefer paying more/i,
        /i don't care about/i,
        /decline and pay full price/i,
        /miss out on savings/i,
        /i'd rather pay full price/i,
        /i prefer to pay more/i,
        /i don't want the (discount|deal|offer|savings)/i,
        /i like paying full price/i
    ];

    elements.forEach(el => {

        const t = scanText(el, 300);

        if (!t) return;

        shame.forEach((r, i) => {

            const m = t.match(r);

            if (m) {

                add(
                    2,
                    el,
                    m[0],
                    "shame",
                    "shame-" + i + "-" + m[0].toLowerCase()
                );
            }
        });
    });

    // ==================================================
    // 4. HIDDEN COSTS - GENERAL WEBSITES
    // ==================================================

    const fee =
        /\b(convenience fees?|platform fees?|handling fees?|service charges?|delivery fees?|delivery charges?|processing fees?|booking fees?|checkout fees?|transaction fees?|packaging charges?|shipping charges?|additional fees?|extra charges?|other charges?|taxes and fees|internet handling fees?|payment gateway fees?)\b/i;

    const feeContext =
        /\b(added at checkout|extra|additional|charged separately|charged at checkout|payable at checkout|not included|over and above|on top of|will be added|may apply|taxes extra)\b/i;

    const directFee = [
        /fee added at checkout/i,
        /additional charges may apply/i,
        /extra charges may apply/i,
        /not included in the (displayed )?price/i,
        /taxes and charges extra/i,
        /payable separately at checkout/i,
        /additional fee applies/i,
        /price excludes (taxes|fees|shipping|delivery)/i
    ];

    elements.forEach(el => {

        const t = scanText(el, 300);

        if (!t) return;

        const direct = directFee
            .map(r => t.match(r))
            .find(Boolean);

        const f = t.match(fee);
        const c = t.match(feeContext);

        const evidence = direct?.[0] ||
            (f && c ? f[0] + " — " + c[0] : "");

        if (evidence) {

            add(
                3,
                el,
                evidence,
                "fee",
                evidence.toLowerCase()
            );
        }
    });

    // ==================================================
    // BOOKMYSHOW CONVENIENCE FEE DETECTION
    // ==================================================

    if (isBookMyShow) {

        const bmsFee =
            /\b(convenience fees?|internet handling fees?|booking fees?|service fees?|service charges?|platform fees?|processing fees?|payment gateway fees?|handling fees?|transaction fees?|additional charges?|other charges?|extra charges?)\b/i;

        const money =
            /(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?/gi;

        elements.forEach(el => {

            if (!allowed(el)) return;

            const own = directText(el);

            if (!own) return;

            const label = own.match(bmsFee);

            if (!label) return;

            let current = el;
            let detectedAmount = null;
            let target = el;

            for (let level = 0; level < 5 && current; level++) {

                if (!allowed(current)) break;

                const currentText = text(current);

                const currentAmounts = [
                    ...currentText.matchAll(money)
                ];

                if (
                    bmsFee.test(currentText) &&
                    currentAmounts.length === 1
                ) {

                    detectedAmount = currentAmounts[0][0];
                    target = current;
                    break;
                }

                current = current.parentElement;
            }

            if (!detectedAmount) return;

            const evidence =
                "Additional charge: " +
                label[0] +
                " — " +
                detectedAmount;

            add(
                3,
                target,
                evidence,
                "bms-hidden-cost",
                evidence.toLowerCase()
            );
        });
    }

    // ==================================================
    // SWIGGY FOOD DELIVERY + INSTAMART
    // ==================================================

    if (isSwiggy) {

        function swTextNodes(callback) {

            const walker = document.createTreeWalker(
                document.body,
                NodeFilter.SHOW_TEXT
            );

            let node;

            while ((node = walker.nextNode())) {

                const value = node.textContent
                    .replace(/\s+/g, " ")
                    .trim();

                if (!value || value.length > 350) continue;

                const parent = node.parentElement;

                if (!parent || !allowed(parent)) continue;

                callback(parent, value);
            }
        }

        function swRow(el) {

            let n = el;

            for (
                let i = 0;
                i < 4 && n && n !== document.body;
                i++, n = n.parentElement
            ) {

                const t = text(n);

                if (/(₹|rs\.?)\s*[\d,]+/i.test(t) && t.length <= 120) {

                    return { row: n, rowText: t };
                }
            }

            return { row: el, rowText: text(el) };
        }

        const swRules = [

            [3, "Platform fee added at checkout",
                /\bplatform\s+fees?\b/i, true],

            [3, "Extra fee added at checkout",
                /\b(surge|rain|late[- ]night|small[- ]cart|handling|long[- ]distance|peak[- ]hour|packaging)\s+(fees?|charges?)\b/i, true],

            [3, "Auto-renewing subscription",
                /\bauto[- ]?renew\w*/i, false],

            [3, "Paid membership nudge",
                /\b\d+\s+free\s+deliver(y|ies)\b.{0,60}/i, true],

            [1, "Membership added to basket",
                /\b(membership|swiggy\s*one(\s*lite)?|one\s*lite)\b.{0,60}\b(added\s+to\s+(your\s+)?(cart|basket|order)|auto[- ]?(added|applied|selected))\b/i, false],

            [0, "Urgency wording",
                /\b(filling|going)\s+fast\b|\bgrab\s+(it\s+)?now\b|\bdon'?t\s+miss\s+out\b|\blast\s+few\b|\balmost\s+gone\b|\boffer\s+valid\s+(for|only)\b.{0,40}\b(mins?|minutes?|hours?|today)\b/i, false],

            [2, "Confirmshaming wording",
                /\bno,?\s*i('?ll|\s+will)\s+(pay|skip|miss|take\s+the\s+risk|continue\s+without)\b.{0,50}|\bcontinue\s+without\s+(saving|free\s+delivery)\b|\bi\s+(prefer|like)\s+(to\s+)?pay(ing)?\s+(more|full)\b/i, false]
        ];

        const swSavings =
            /\byou(?:'ve|\s+have)?\s+saved\s+(?:₹|rs\.?)\s*[\d,]+/i;

        let swPlatformFee = false;
        const swSavingsEls = [];

        const swBundled =
            /\bgst\s*(&|and)\s*(other|restaurant)\s+charges?\b/i;

        const swAmount = str => {

            const m = str.match(/(?:₹|rs\.?)\s*([\d,]+(?:\.\d+)?)/i);

            return m ? parseFloat(m[1].replace(/,/g, "")) : null;
        };

        let swItemTotal = null;
        const swBundledRows = [];

        swTextNodes((el, value) => {

            if (swSavings.test(value)) {
                swSavingsEls.push({ el, value });
            }

            if (/^item\s+total$/i.test(value)) {

                swItemTotal = swAmount(swRow(el).rowText);

                return;
            }

            if (swBundled.test(value)) {

                const { row, rowText } = swRow(el);

                const amount = swAmount(rowText);

                if (amount) swBundledRows.push({ row, rowText, amount });

                return;
            }

            swRules.some(([index, label, regex, needsAmount]) => {

                const m = value.match(regex);

                if (!m) return false;

                let target = el;
                let shown = m[0];

                if (needsAmount) {

                    const { row, rowText } = swRow(el);

                    if (!/(₹|rs\.?)\s*[\d,]+/i.test(rowText)) {
                        return true;
                    }

                    target = row;
                    shown = rowText;
                }

                if (/platform\s+fee/i.test(label)) swPlatformFee = true;

                add(
                    index,
                    target,
                    label + ": " + shown,
                    "swiggy-text",
                    "swiggy-" + label + "-" + shown.toLowerCase()
                );

                return true;
            });
        });

        swBundledRows.forEach(({ row, rowText, amount }) => {

            const share = swItemTotal
                ? " (about " + Math.round(amount / swItemTotal * 100) +
                  "% of the item total, not itemised)"
                : " (not itemised)";

            swPlatformFee = true;

            add(
                3,
                row,
                "Charges bundled into one line: " + rowText + share,
                "swiggy-bundled",
                "swiggy-bundled-" + amount
            );
        });

        if (swPlatformFee) {

            swSavingsEls.forEach(({ el, value }) => {

                add(
                    3,
                    el,
                    "Savings message shown next to platform fee: " + value,
                    "swiggy-savings",
                    "swiggy-savings-" + value.toLowerCase()
                );
            });
        }

        // SWIGGY PRESELECTED ADD-ONS

        const swUpsell =
            /\b(swiggy\s*one(\s*lite)?|one\s*lite|membership|donat\w*|feeding\s*india|tips?|insurance|protection|subscription)\b/i;

        const swIgnore = /cutlery|no[- ]contact|contactless/i;

        const swOn = /(^|[\s_-])(checked|selected)($|[\s_-])/i;

        const swPicked = [];

        document.querySelectorAll(
            [
                'input[type="checkbox"]:checked',
                '[role="checkbox"][aria-checked="true"]',
                '[role="switch"][aria-checked="true"]',
                '[data-state="checked"]'
            ].join(",")
        ).forEach(el => swPicked.push({ el, strict: true }));

        document.querySelectorAll("body *").forEach(el => {

            const cls =
                typeof el.className === "string" ? el.className : "";

            if (cls && swOn.test(cls)) {
                swPicked.push({ el, strict: false });
            }
        });

        swPicked.forEach(({ el, strict }) => {

            let card = el;
            let label = "";

            for (let i = 0; i < 5 && card; i++, card = card.parentElement) {

                const t = text(card);

                if (t.length < 8 || t.length > 300) continue;

                if (swIgnore.test(t) || !swUpsell.test(t)) continue;

                if (!strict && !/(₹|rs\.?)\s*[\d,]+/i.test(t)) continue;

                label = t;
                break;
            }

            if (!label) return;

            add(
                1,
                card,
                "Preselected option: " + label,
                "swiggy-selected",
                "swiggy-preselected-" + label.toLowerCase()
            );
        });
    }

    // ==================================================
    // 5. DISGUISED ADS - AMAZON PRODUCT PAGE IMPROVEMENT
    // ==================================================

    if (isAmazonProduct) {

        const amazonAdSelectors = [
            '[data-component-type="sp-sponsored-result"]',
            '[data-sponsored="true"]',
            '[data-ad-details]',
            '[data-cel-widget*="sp_detail"]',
            '[cel_widget_id*="sp_detail"]',
            '[data-testid*="sponsored"]',
            '.AdHolder',
            '.s-sponsored-list-item',
            '.sp-sponsored-result'
        ];

        const amazonAdElements = new Set();

        document.querySelectorAll(
            amazonAdSelectors.join(",")
        ).forEach(el => {

            if (allowed(el)) {
                amazonAdElements.add(el);
            }
        });

        document.querySelectorAll(
            '[data-component-type], [data-cel-widget], [cel_widget_id]'
        ).forEach(el => {

            if (!allowed(el)) return;

            const metadata = [
                el.getAttribute("data-component-type"),
                el.getAttribute("data-cel-widget"),
                el.getAttribute("cel_widget_id")
            ].filter(Boolean).join(" ").toLowerCase();

            if (
                /sponsored|sp_detail|ad-placement|ad-container/.test(metadata)
            ) {
                amazonAdElements.add(el);
            }
        });

        const adDisclosure = [
            /^sponsored$/i,
            /^advertisement$/i,
            /^advertising$/i,
            /^paid promotion$/i,
            /^ad$/i
        ];

        function hasAdDisclosure(el) {

            if (!el) return false;

            const nodes = [
                el,
                ...el.querySelectorAll(
                    "span,a,div,label,small"
                )
            ];

            return nodes.some(node => {

                if (!visible(node)) return false;

                const value = directText(node);

                if (!value) return false;

                return adDisclosure.some(regex =>
                    regex.test(value)
                );
            });
        }

        amazonAdElements.forEach(el => {

            if (!allowed(el)) return;

            if (hasAdDisclosure(el)) return;

            const previous = el.previousElementSibling;
            const next = el.nextElementSibling;

            if (
                (previous && hasAdDisclosure(previous)) ||
                (next && hasAdDisclosure(next))
            ) {
                return;
            }

            const rect = el.getBoundingClientRect();

            if (
                rect.width > window.innerWidth * 0.95 &&
                rect.height > window.innerHeight * 0.8
            ) {
                return;
            }

            add(
                4,
                el,
                "Potential Amazon advertising placement without visible disclosure",
                "amazon-disguised-ad",
                "amazon-undisclosed-" +
                    (el.id || el.getAttribute("data-cel-widget") ||
                    text(el).slice(0, 80)).toLowerCase()
            );
        });
    }

    // ==================================================
    // 5B. DISGUISED ADS - OTHER SUPPORTED WEBSITES
    // ==================================================

    if (!isAmazonProduct) {

        const adSelector = [
            '[data-sponsored="true"]',
            '[data-ad="true"]',
            '[aria-label*="sponsored" i]',
            '[aria-label*="advertisement" i]',
            '[class*="sponsored-products" i]',
            '[class*="advertisement" i]',
            '[class*="ad-container" i]',
            '[data-testid*="sponsored" i]'
        ].join(",");

        const disclosure =
            /\b(sponsored|advertisement|advertising|promoted|paid partnership|paid promotion)\b/i;

        document.querySelectorAll(adSelector).forEach(el => {

            if (!allowed(el)) return;

            const t = text(el) + " " +
                (el.getAttribute("aria-label") || "");

            if (!disclosure.test(t)) {

                add(
                    4,
                    el,
                    "Possible advertisement without clear disclosure",
                    "ad",
                    "undisclosed-ad-" +
                        text(el).slice(0, 100).toLowerCase()
                );
            }
        });
    }

    // ==================================================
    // SELECT, DEDUPLICATE AND HIGHLIGHT DETECTED ELEMENTS
    // ==================================================

    function bestElement(list) {

        const unique = [...new Set(list)].filter(allowed);

        unique.sort((a, b) => {

            const ar = a.getBoundingClientRect();
            const br = b.getBoundingClientRect();

            return ar.width * ar.height -
                br.width * br.height;
        });

        return unique[0] || null;
    }

    const areaOf = el => {

        const r = el.getBoundingClientRect();

        return r.width * r.height;
    };

    const normEvidence = s =>
        s.toLowerCase()
            .replace(/preselected (hotel )?(add-on|option):/g, "")
            .replace(/\s+/g, " ")
            .trim();

    // Smallest elements first, so when a card and its parent
    // both match, only the inner (real) option is kept.

    const ranked = [...signals.values()]
        .map(signal => ({ signal, el: bestElement(signal.elements) }))
        .filter(x => x.el)
        .sort((a, b) => areaOf(a.el) - areaOf(b.el));

    const accepted = [];
    const usedTargets = new Set();

    ranked.forEach(({ signal, el }) => {

        const target = highlightTarget(el);

        if (!target || usedTargets.has(target)) return;

        const norm = normEvidence(signal.evidence);

        if (signal.index === 1) {

            const duplicate = accepted.some(a =>
                a.index === 1 && (
                    a.el.contains(el) ||
                    el.contains(a.el) ||
                    (
                        norm.length >= 15 &&
                        a.norm.length >= 15 &&
                        (norm.includes(a.norm) || a.norm.includes(norm))
                    )
                )
            );

            if (duplicate) return;
        }

        usedTargets.add(target);

        accepted.push({ index: signal.index, el, norm });

        if (showHighlights) highlight(target);

        const p = patterns[signal.index];

        p.count++;

        if (p.examples.length < 10) {
            p.examples.push(signal.evidence);
        }
    });

    // Remove marks that this scan did not paint again
    // (all marks when highlights are switched off).

    clearOld(showHighlights ? usedTargets : new Set());

    // ==================================================
    // RISK SCORE
    // ==================================================

    let score = 0;

    patterns.forEach((p, i) => {

        score += categories[i].weight *
            Math.min(p.count, 3) / 3;
    });

    return {

        site: location.hostname,

        product: document.title || location.hostname,

        score: Math.round(score),

        patterns
    };
}

// ==================================================
// CLEAR PAGE HIGHLIGHTS (injected into the web page)
// ==================================================

function clearPageHighlights() {

    const props = [
        "outline",
        "outline-offset",
        "box-shadow",
        "background-color"
    ];

    document.querySelectorAll("[data-darkscan]").forEach(el => {

        let old = {};

        try {
            old = JSON.parse(el.dataset.darkscanOld || "{}");
        } catch (e) {
            old = {};
        }

        props.forEach(prop => {

            const saved = old[prop] || ["", ""];

            el.style.setProperty(prop, saved[0], saved[1]);
        });

        delete el.dataset.darkscan;
        delete el.dataset.darkscanOld;
    });

    return true;
}

// ==================================================
// RISK LEVEL
// ==================================================

function getRiskLevel(score) {

    if (score < 20) return "Low Risk";

    if (score < 45) return "Moderate Risk";

    if (score < 70) return "High Risk";

    return "Very High Risk";
}

// ==================================================
// DISPLAY RESULTS
// ==================================================

function displayResults(result) {

    resultsSection.hidden = false;

    scoreElement.textContent =
        result.score + "%";

    riskLevelElement.textContent =
        getRiskLevel(result.score);

    const circumference = 2 * Math.PI * 48;

    gaugeProgress.style.strokeDasharray =
        circumference;

    gaugeProgress.style.strokeDashoffset =
        circumference * (1 - result.score / 100);

    gaugeProgress.style.stroke =
        result.score < 20 ? "#22c55e" :
        result.score < 45 ? "#eab308" :
        result.score < 70 ? "#f97316" :
        "#ef4444";

    const total = result.patterns.reduce(
        (s, p) => s + p.count,
        0
    );

    const found = result.patterns.filter(
        p => p.count > 0
    ).length;

    summaryElement.textContent =
        total + " indicators found across " +
        found + " of 5 categories.";

    patternsContainer.replaceChildren();

    result.patterns.forEach(pattern => {

        const item = document.createElement("div");

        item.className = "pattern-item";

        const heading = document.createElement("div");

        heading.className = "pattern-heading";

        const name = document.createElement("span");

        name.textContent = pattern.name;

        const count = document.createElement("span");

        count.className = "pattern-count";

        count.textContent = pattern.count + " found";

        heading.append(name, count);

        item.appendChild(heading);

        if (pattern.examples.length) {

            pattern.examples.forEach(example => {

                const p = document.createElement("p");

                p.textContent = "• " + example;

                item.appendChild(p);
            });

        } else {

            const p = document.createElement("p");

            p.textContent = "No indicators detected.";

            item.appendChild(p);
        }

        patternsContainer.appendChild(item);
    });
}

// ==================================================
// SAVE SCAN REPORT
// ==================================================

async function saveScanReport(url, result) {

    // Keep the browser copy
    const { scanHistory = [] } =
        await chrome.storage.local.get("scanHistory");

    scanHistory.unshift({
        id: Date.now(),
        url,
        site: result.site,
        product: result.product,
        score: result.score,
        riskLevel: getRiskLevel(result.score),
        patterns: result.patterns,
        timestamp: new Date().toISOString()
    });

    await chrome.storage.local.set({
        scanHistory: scanHistory.slice(0, 100)
    });

    // Send the report to Flask, which stores it in MongoDB Atlas
    const response = await fetch("http://127.0.0.1:5000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            url,
            score: result.score,
            patterns: result.patterns
        })
    });

    if (!response.ok) {
        throw new Error("Atlas save failed: " + await response.text());
    }
}

// ==================================================
// SHARED SCAN RUNNER
// ==================================================

const liveToggle = document.getElementById("liveToggle");
const highlightToggle = document.getElementById("highlightToggle");

let scanning = false;

async function getActiveTab() {

    const tabs = await chrome.tabs.query({

        active: true,

        currentWindow: true
    });

    const tab = tabs[0];

    if (
        !tab?.id ||
        !tab.url ||
        !/^https?:\/\//i.test(tab.url)
    ) {

        throw new Error(
            "Open a normal website before scanning."
        );
    }

    return tab;
}

// manual = true  -> button click: shows status, saves report
// manual = false -> automatic live rescan: silent, no report saved

async function runScan(manual) {

    if (scanning) return;

    scanning = true;

    if (manual) {

        scanButton.disabled = true;

        resultsSection.hidden = true;

        statusText.textContent = "Scanning webpage...";
    }

    try {

        const tab = await getActiveTab();

        const showHighlights = highlightToggle.checked;

        const response =
            await chrome.scripting.executeScript({

                target: {
                    tabId: tab.id
                },

                func: scanPage,

                args: [showHighlights]
            });

        const result = response[0]?.result;

        if (!result) {

            throw new Error(
                "Could not scan this webpage."
            );
        }

        displayResults(result);

        if (manual) {

            try {

                await saveScanReport(tab.url, result);

                statusText.textContent =
                    "Scan completed. Report saved successfully.";

            } catch (e) {

                console.error(e);

                statusText.textContent =
                    "Scan completed, but saving failed.";
            }

        } else {

            statusText.textContent =
                "Live result for this page.";
        }

    } catch (error) {

        console.error("Scanner error:", error);

        if (manual) statusText.textContent = error.message;

    } finally {

        scanning = false;

        if (manual) scanButton.disabled = false;
    }
}

// ==================================================
// DASHBOARD BUTTON
// ==================================================

dashboardButton.addEventListener("click", () => {

    chrome.tabs.create({

        url: chrome.runtime.getURL("dashboard.html")
    });
});

// ==================================================
// SCAN BUTTON
// ==================================================

scanButton.addEventListener("click", () => runScan(true));

// ==================================================
// CLEAR BUTTON
// ==================================================

clearButton.addEventListener("click", async () => {

    try {

        const tabs = await chrome.tabs.query({

            active: true,

            currentWindow: true
        });

        if (tabs[0]?.id) {

            await chrome.scripting.executeScript({

                target: {
                    tabId: tabs[0].id
                },

                func: clearPageHighlights
            });
        }

        statusText.textContent =
            "Highlights cleared.";

    } catch (error) {

        console.error(error);

        statusText.textContent =
            "Could not clear highlights.";
    }
});

// ==================================================
// LIVE DETECTION AND HIGHLIGHT TOGGLES
// ==================================================

const LIVE_INTERVAL_MS = 2500;

let liveTimer = null;

function startLiveLoop() {

    stopLiveLoop();

    // Amazon and similar sites render add-ons after load, so one
    // scan is not enough: keep rescanning while the popup is open.

    liveTimer = setInterval(() => {

        if (liveToggle.checked && !document.hidden) {
            runScan(false);
        }

    }, LIVE_INTERVAL_MS);
}

function stopLiveLoop() {

    if (liveTimer) {

        clearInterval(liveTimer);

        liveTimer = null;
    }
}

(async () => {

    const s = await chrome.storage.local.get({
        liveEnabled: true,
        showHighlights: true
    });

    liveToggle.checked = s.liveEnabled;
    highlightToggle.checked = s.showHighlights;

    const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
    });

    if (tab?.id) {

        const key = "tab_" + tab.id;

        try {

            const data = await chrome.storage.session.get(key);

            if (data[key]) {

                displayResults(data[key]);

                statusText.textContent =
                    "Live result for this page.";
            }

        } catch (e) {

            console.error(e);
        }

        chrome.storage.onChanged.addListener((changes, area) => {

            if (area === "session" && changes[key]?.newValue) {

                displayResults(changes[key].newValue);
            }
        });
    }

    if (s.liveEnabled) {

        // Immediate scan on open, then keep scanning.

        runScan(false);
    }

    startLiveLoop();
})();

liveToggle.addEventListener("change", async () => {

    await chrome.storage.local.set({
        liveEnabled: liveToggle.checked
    });

    if (liveToggle.checked) {

        runScan(false);

        startLiveLoop();

    } else {

        stopLiveLoop();
    }
});

highlightToggle.addEventListener("change", async () => {

    await chrome.storage.local.set({
        showHighlights: highlightToggle.checked
    });

    try {

        if (highlightToggle.checked) {

            await runScan(false);

        } else {

            const tab = await getActiveTab();

            await chrome.scripting.executeScript({

                target: {
                    tabId: tab.id
                },

                func: clearPageHighlights
            });
        }

    } catch (e) {

        console.error(e);
    }
});

window.addEventListener("unload", stopLiveLoop);