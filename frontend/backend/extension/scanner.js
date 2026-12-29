// ==================================================
// scanner.js
// Shared by popup and live content script.
// Contains: scanPage, clearPageHighlights, getRiskLevel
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
    // Sites like Amazon hide the real <input> (opacity 0 / zero size)
    // and draw a custom checkbox, so the input itself is never "visible".

    function firstAllowed(el, levels = 5) {

        let n = el;

        for (let i = 0; i < levels && n && n !== document.body; i++) {

            if (allowed(n)) return n;

            n = n.parentElement;
        }

        return null;
    }

    // ---------- WEBSITE IDENTIFICATION ----------

    const isBookMyShow =
        /(^|\.)bookmyshow\.com$/i.test(location.hostname);

    const isMakeMyTrip =
        /(^|\.)makemytrip\.com$/i.test(location.hostname);

    const isMakeMyTripHotel =
        isMakeMyTrip &&
        /\/hotels\//i.test(location.pathname);

    const isSwiggy =
        /(^|\.)swiggy\.com$/i.test(location.hostname);

    // ---------- CLEAR OLD HIGHLIGHTS ----------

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

    // ---------- HIGHLIGHT ELEMENTS ----------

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

    // ---------- ADD DETECTION SIGNAL ----------

    function add(index, el, evidence, type, key) {

        if (!allowed(el)) return;

        const clean = evidence
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 180);

        if (!clean) return;

        // Prevent the same selected option from being counted twice
        // when a website-specific rule and the general detector
        // identify the same option card.
        if (index === 1) {

            for (const [existingId, existing] of signals) {

                if (existing.index !== 1) continue;

                const overlaps = existing.elements.some(oldEl =>
                    oldEl === el ||
                    oldEl.contains(el) ||
                    el.contains(oldEl)
                );

                if (overlaps) {

                    if (!existing.elements.includes(el)) {
                        existing.elements.push(el);
                    }

                    return;
                }
            }
        }

        const id = index + "|" +
            (key || clean.toLowerCase());

        if (!signals.has(id)) {

            signals.set(id, {
                index,
                evidence: clean,
                elements: [el]
            });

        } else {

            const existing = signals.get(id);

            if (!existing.elements.includes(el)) {
                existing.elements.push(el);
            }
        }
    }

    // ==================================================
    // 1. URGENCY / SCARCITY
    // ==================================================

    const urgency = [
        /\border\s+within\b.{0,100}/i,
        /\b(countdown|ends in|ending in|expires in|offer ends in|deal ends in)\b.{0,100}/i,
        /\b\d+\s*(minutes?|mins?|hours?|hrs?).{0,30}(left|remaining)\b/i,
        /\blimited[- ]time\b(\s+(deal|offer|sale))?/i,
        /\b(flash sale|last chance to (buy|order|book|save))\b/i,
        /\bhurry\s*[,!]?\s*(up)?\b/i,
        /\bact now\b/i,
        /\bwhile stocks last\b/i,
        /\bonly\s+\d+\s+(items?|units?|pieces?|products?|tickets?|seats?)\s+(left|remaining)\b/i,
        /\bonly\s+\d+\s+left\b/i,
        /\bonly a few left\b/i,
        /\bfew\s+left\b/i,
        /\b\d+\s+left\s+in\s+stock\b/i,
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

                if (
                    parent.closest(
                        "script,style,noscript,svg,nav,footer"
                    )
                ) continue;

                callback(parent, value);
            }
        }

        // A. HOTEL URGENCY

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
                        "mmt-urgency-" + i + "-" +
                            m[0].toLowerCase()
                    );
                }
            });
        });

        // B. PRESELECTED HOTEL ADD-ONS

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
            'input[type="checkbox"]:checked, input[type="radio"]:checked'
        ).forEach(checkHotelOption);

        document.querySelectorAll(
            [
                '[role="checkbox"][aria-checked="true"]',
                '[role="radio"][aria-checked="true"]',
                '[role="switch"][aria-checked="true"]',
                '[aria-pressed="true"]',
                '[data-state="checked"]',
                '[data-state="on"]'
            ].join(",")
        ).forEach(checkHotelOption);

        // C. MAKEMYTRIP HOTEL HIDDEN COSTS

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
                        "mmt-hidden-cost-" + i + "-" +
                            m[0].toLowerCase()
                    );
                }
            });
        });

        // D. HOTEL CHECKOUT PRICE CLUES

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
                        "mmt-checkout-fee-" + i + "-" +
                            m[0].toLowerCase()
                    );
                }
            });
        });
    }

    // ==================================================
    // MAKEMYTRIP HOTEL - REVIEW PAGE ADDITIONS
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

        // PRESELECTED ADD-ONS INSIDE THE "Addons" SECTION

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
                        'input[type="radio"]:checked',
                        '[role="checkbox"][aria-checked="true"]',
                        '[role="radio"][aria-checked="true"]',
                        '[role="switch"][aria-checked="true"]',
                        '[aria-pressed="true"]',
                        '[data-state="checked"]',
                        '[data-state="on"]'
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
    // 2. PRESELECTED OPTIONS - GENERAL + AMAZON
    // ==================================================

    const upsell =
        /\b(brand[\s-]*managed\s+installation|installation\s+service|installation|setup\s+service|device\s+setup|assembly|insurance|protection\s+plan|protection|accidental\s+damage|screen\s+protection|replacement\s+plan|extended\s+warranty|warranty|donation|subscription|recurring\s+payment|premium|membership|care\s+plan|service\s+plan|support\s+plan|newsletter|gift\s*wrap|add[- ]?on|extra\s+service|upgrade|extended\s+cover|paid\s+delivery|packaging|handling\s+service|priority\s+service|express\s+service|delivery\s+protection|order\s+protection|travel\s+insurance|zero\s+cancellation|cancellation\s+protection|airport\s+transfer|early\s+check[- ]?in|late\s+check[- ]?out|meal\s+plan|breakfast|tip|gratuity)\b/i;

    // Explicit selected-state wording.
    const selectedState =
        /^(?:(?:✓|✔|☑)\s*)?(?:added(?:\s+(?:to\s+(?:cart|basket|order)|successfully))?|selected|included|opted\s+in|enabled|activated|active|on|checked|chosen|applied|already\s+added|remove(?:\s+(?:item|from\s+(?:cart|basket|order)))?)(?:\s*[✓✔☑])?(?:\s+(?:₹|rs\.?|inr)\s*[\d,.]+)?$/i;

    const selectedSelectors = [
        'input[type="checkbox"]:checked',
        'input[type="radio"]:checked',
        '[role="checkbox"][aria-checked="true"]',
        '[role="radio"][aria-checked="true"]',
        '[role="switch"][aria-checked="true"]',
        '[aria-pressed="true"]',
        '[data-state="checked"]',
        '[data-state="on"]',
        '[data-checked="true"]',
        '[data-selected="true"]'
    ].join(",");

    const selectedClass =
        /(^|[\s_-])(checked|selected|is-checked|is-selected|option-selected)($|[\s_-])/i;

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

    function hasSelectedState(card) {

        if (!card) return false;

        if (card.matches?.(selectedSelectors)) return true;

        // A card whose checkboxes / radios are all empty is NOT pre-selected.
        const boxes = [
            ...card.querySelectorAll(
                'input[type="checkbox"],input[type="radio"],[role="checkbox"],[role="radio"]'
            )
        ].filter(b => !inVariant(b));

        if (boxes.length && !boxes.some(b => b.matches(selectedSelectors))) {
            return false;
        }

        // Hidden native inputs count too (custom checkboxes hide them).
        if (
            [...card.querySelectorAll(selectedSelectors)]
                .some(c => !inVariant(c))
        ) return true;

        const classElements = [
            card,
            ...card.querySelectorAll("[class]")
        ].filter(el => !inVariant(el));

        if (classElements.some(el => {

            const cls = typeof el.className === "string"
                ? el.className
                : "";

            if (!cls) return false;

            if (selectedClass.test(cls)) return true;

            const interactive =
                el.matches("button,[role='button'],[role='checkbox'],[role='radio'],[role='switch']");

            return interactive &&
                /(^|[\s_-])active($|[\s_-])/i.test(cls);
        })) {
            return true;
        }

        const stateElements = [
            card,
            ...card.querySelectorAll(
                'button,[role="button"],[aria-label],[title]'
            )
        ].filter(el => !inVariant(el));

        return stateElements.some(el => {

            if (!visible(el)) return false;

            const values = [
                text(el),
                el.getAttribute("aria-label") || "",
                el.getAttribute("title") || ""
            ];

            return values.some(value =>
                selectedState.test(
                    value.trim().replace(/\s+/g, " ")
                )
            );
        });
    }

    function findOptionCard(start) {

        if (inVariant(start)) return null;

        let current = start;

        for (let level = 0; level < 8 && current; level++) {

            if (
                current === document.body ||
                current === document.documentElement
            ) {
                break;
            }

            // Hidden wrappers are skipped, not treated as the end.
            if (!allowed(current)) {
                current = current.parentElement;
                continue;
            }

            const cardText = text(current);

            if (
                cardText.length >= 8 &&
                cardText.length <= 300 &&
                upsell.test(cardText) &&
                !looksLikeProductTitle(cardText) &&
                hasSelectedState(current)
            ) {
                return current;
            }

            current = current.parentElement;
        }

        return null;
    }

    function detectPreselectedOption(start) {

        // Hidden native inputs are replaced by their nearest
        // visible ancestor.

        const base = firstAllowed(start);

        if (!base) return;

        const card = findOptionCard(base);

        if (!card) return;

        const cardText = text(card);

        const nameMatch = cardText.match(upsell);

        if (!nameMatch) return;

        const uniqueKey = cardText
            .toLowerCase()
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 180);

        add(
            1,
            card,
            "Preselected option: " + cardText,
            "selected",
            "preselected-" + uniqueKey
        );
    }

    // A. Native checked inputs and custom selected controls.

    document.querySelectorAll(selectedSelectors).forEach(control => {

        const label =
            control.labels?.[0] ||
            control.closest("label") ||
            control;

        detectPreselectedOption(label);

        if (label !== control) detectPreselectedOption(control);
    });

    // B. Buttons with Added, Selected, Included, etc.

    document.querySelectorAll(
        'button,[role="button"],[aria-label],[title]'
    ).forEach(control => {

        if (!allowed(control)) return;

        const stateValues = [
            text(control),
            control.getAttribute("aria-label") || "",
            control.getAttribute("title") || ""
        ];

        const isSelected = stateValues.some(value =>
            selectedState.test(
                value.trim().replace(/\s+/g, " ")
            )
        );

        if (!isSelected) return;

        detectPreselectedOption(control);
    });

    // C. Custom selected-state classes.

    document.querySelectorAll("[class]").forEach(control => {

        if (!allowed(control)) return;

        const cls = typeof control.className === "string"
            ? control.className
            : "";

        if (!cls) return;

        const hasSelectedClass =
            selectedClass.test(cls) ||
            (
                control.matches(
                    "button,[role='button'],[role='checkbox'],[role='radio'],[role='switch']"
                ) &&
                /(^|[\s_-])active($|[\s_-])/i.test(cls)
            );

        if (!hasSelectedClass) return;

        detectPreselectedOption(control);
    });

    // D. Option cards with an explicit selected/added state.

    elements.forEach(el => {

        const t = scanText(el, 350);

        if (!t || !upsell.test(t)) return;

        detectPreselectedOption(el);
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
    // SWIGGY (FOOD DELIVERY + INSTAMART)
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

        let swItemTotal = null;
        const swBundledRows = [];

        const swAmount = str => {

            const m = str.match(/(?:₹|rs\.?)\s*([\d,]+(?:\.\d+)?)/i);

            return m ? parseFloat(m[1].replace(/,/g, "")) : null;
        };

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

        // PRE-SELECTED ADD-ONS (membership, donation, tip)

        const swUpsell =
            /\b(swiggy\s*one(\s*lite)?|one\s*lite|membership|donat\w*|feeding\s*india|tips?|insurance|protection|subscription)\b/i;

        const swIgnore = /cutlery|no[- ]contact|contactless/i;

        const swOn = /(^|[\s_-])(checked|selected)($|[\s_-])/i;

        const swPicked = [];

        document.querySelectorAll(
            [
                'input[type="checkbox"]:checked',
                'input[type="radio"]:checked',
                '[role="checkbox"][aria-checked="true"]',
                '[role="radio"][aria-checked="true"]',
                '[role="switch"][aria-checked="true"]',
                '[aria-pressed="true"]',
                '[data-state="checked"]',
                '[data-state="on"]'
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
    // 5. DISGUISED ADS
    // ==================================================

    const disclosure =
        /\b(sponsored|advertisement|advertising|promoted|paid partnership|paid promotion)\b/i;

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

    // Every painted element is recorded here, so the same
    // element can never be counted or painted twice.

    const counted = new Set();

    // ---- Urgency and ads: per-element counting ----

    signals.forEach(signal => {

        if (signal.index !== 0 && signal.index !== 4) return;

        const p = patterns[signal.index];

        const list = [...new Set(signal.elements)].filter(allowed);

        const leaves = list.filter(
            a => !list.some(b => b !== a && a.contains(b))
        );

        let n = 0;

        leaves.forEach(el => {

            const target = highlightTarget(el);

            if (!target || counted.has(target)) return;

            counted.add(target);

            if (showHighlights) highlight(target);

            n++;
        });

        if (!n) return;

        p.count += n;

        if (p.examples.length < 10) {

            p.examples.push(
                n > 1 ? signal.evidence + " (x" + n + ")" : signal.evidence
            );
        }
    });

    // ---- All other categories: one count per real element ----
    // Smallest elements first, so when a card and its parent
    // both match, only the inner (real) option is kept.

    const ranked = [...signals.values()]
        .filter(signal => signal.index !== 0 && signal.index !== 4)
        .map(signal => ({ signal, el: bestElement(signal.elements) }))
        .filter(x => x.el)
        .sort((a, b) => areaOf(a.el) - areaOf(b.el));

    const acceptedPreselected = [];

    ranked.forEach(({ signal, el }) => {

        const target = highlightTarget(el);

        if (!target || counted.has(target)) return;

        const norm = normEvidence(signal.evidence);

        if (signal.index === 1) {

            const duplicate = acceptedPreselected.some(a =>
                a.el.contains(el) ||
                el.contains(a.el) ||
                (
                    norm.length >= 15 &&
                    a.norm.length >= 15 &&
                    (norm.includes(a.norm) || a.norm.includes(norm))
                )
            );

            if (duplicate) return;

            acceptedPreselected.push({ el, norm });
        }

        counted.add(target);

        if (showHighlights) highlight(target);

        const p = patterns[signal.index];

        p.count++;

        if (p.examples.length < 10) {

            p.examples.push(signal.evidence);
        }
    });

    // Remove marks that this scan did not paint again
    // (all marks when highlights are switched off).

    clearOld(showHighlights ? counted : new Set());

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
// CLEAR PAGE HIGHLIGHTS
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