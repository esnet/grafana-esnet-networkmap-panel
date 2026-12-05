// minimal framework to make Web Components usable.
// v0.1
export class BindableHTMLElement extends HTMLElement {
    // syntactical sugar for event bindings to IDs
    bindEvents(bindings){
        let keys = Object.keys(bindings);
        let self = this;
        keys.forEach((key)=>{
            if(!bindings[key]){
                throw new Error(`Bad binding supplied for ${key}`)
            }
            let [selector, event] = key.split("@");
            // use JS built-in 'apply' to set "this" keyword properly for callbacks.
            let elements = self.shadow.querySelectorAll(selector)
            if(elements.length < 1) return
            elements.forEach((element)=>{
                element[event] = function(){
                    bindings[key].apply(self, arguments) 
                };
            })
        })
    }
}

export const utils = {
    // excerpted from https://stackoverflow.com/questions/40710628/how-to-convert-snake-case-to-camelcase-in-my-app
    "snakeToCamel": function(str){
      return str.toLowerCase().replace(/([-_][a-z])/g, group =>
        group
          .toUpperCase()
          .replace('-', '')
          .replace('_', '')
      );
    }
}


export const types = {
    "choiceAmong": function(choices, value){
      return choices.indexOf(value) >= 0;
    },
    "boolean": function(value){
        return choiceAmong(["true", 1, "yes", "True", true], value);
    },
    "string": function(value){
        return String(value);
    },
    "number": function(value){
        return Number(value);
    },
    "function": function(value){
        return value;
    }
}


const TEMPLATE_REGEX = /\${[^{}]+}/g;

//get the specified property or nested property of an object (simple path lookup)
function resolveObjPath(path, obj, fallback = '') {
    let output = path.split('.').reduce((res, key) => (res != null ? res[key] : undefined), obj);
    if (output === undefined || output === null) return fallback;
    if (typeof output !== "string") output = JSON.stringify(output);
    return output;
}

// Evaluate a template expression as a JS expression with the variables in scope.
// Falls back to simple property-path lookup if evaluation fails.
// Supports: ${azValue > 100 ? 'high' : 'low'}, ${azValue * 100}, ${name.toUpperCase()}, ${meta.bandwidth}
function evalExpr(expr, variables, fallback = '') {
    // Fast path: simple property lookup (no operators, spaces, or parens)
    if (/^[\w.]+$/.test(expr)) {
        return resolveObjPath(expr, variables, fallback);
    }
    try {
        // Seed globals needed in templates alongside user variables.
        // Proxy has:()=>true ensures missing user vars resolve to undefined
        // rather than falling through to outer scope (ReferenceError).
        const ctx = {
            Math, parseInt, parseFloat, Number, String, Boolean, Array, Object, JSON,
            ...variables,
        };
        const safeVars = new Proxy(ctx, {
            has: () => true,
            get: (t, k) => (k in t ? t[k] : undefined),
        });
        // eslint-disable-next-line no-new-func
        const result = new Function('vars', `with(vars) { return (${expr}); }`)(safeVars);
        if (result === undefined || result === null) return fallback;
        return typeof result === 'string' ? result : JSON.stringify(result);
    } catch (_) {
        // Fall back to simple path lookup for safety
        return resolveObjPath(expr, variables, fallback);
    }
}

export function render(template, variables, fallback) {
    return template.replace(TEMPLATE_REGEX, (match) => {
        const expr = match.slice(2, -1).trim();
        return evalExpr(expr, variables, fallback);
    });
}