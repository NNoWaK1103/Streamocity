var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/ws/lib/constants.js"(exports2, module2) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module2.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: /* @__PURE__ */ Symbol("kIsForOnEventAttribute"),
      kListener: /* @__PURE__ */ Symbol("kListener"),
      kStatusCode: /* @__PURE__ */ Symbol("status-code"),
      kWebSocket: /* @__PURE__ */ Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/ws/lib/buffer-util.js"(exports2, module2) {
    "use strict";
    var { websocketMask, websocketUnmask } = require("http");
    var {
      types: { isAnyArrayBuffer }
    } = require("util");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function concatSlow(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) {
        const buf = list[0];
        if (buf.length === buf.buffer.byteLength) return buf;
        const target2 = Buffer.allocUnsafeSlow(buf.length);
        target2.set(buf);
        return target2;
      }
      const target = Buffer.allocUnsafeSlow(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (isAnyArrayBuffer(data)) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module2.exports = {
      concat,
      concatSlow,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module2.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module2.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = require("bufferutil");
        module2.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module2.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/ws/lib/limiter.js"(exports2, module2) {
    "use strict";
    var kDone = /* @__PURE__ */ Symbol("kDone");
    var kRun = /* @__PURE__ */ Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module2.exports = Limiter;
  }
});

// node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/ws/lib/permessage-deflate.js"(exports2, module2) {
    "use strict";
    var zlib = require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode, NOOP } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = /* @__PURE__ */ Symbol("permessage-deflate");
    var kTotalLength = /* @__PURE__ */ Symbol("total-length");
    var kCallback = /* @__PURE__ */ Symbol("callback");
    var kBuffers = /* @__PURE__ */ Symbol("buffers");
    var windowBitsRegex = /^(?:[89]|1[0-5])$/;
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params2 = {};
        if (this._options.serverNoContextTakeover) {
          params2.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params2.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params2.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params2.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params2.client_max_window_bits = true;
        }
        return params2;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params2) => {
          if (opts.serverNoContextTakeover === false && params2.server_no_context_takeover || params2.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params2.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params2.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params2.client_max_window_bits : !params2.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        if (response.length > 1) {
          throw new Error("Multiple extension negotiation responses");
        }
        const params2 = response[0];
        if (!params2.client_no_context_takeover) {
          if (this._options.clientNoContextTakeover) {
            params2.client_no_context_takeover = true;
          }
        } else if (this._options.clientNoContextTakeover === false) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (this._options.serverNoContextTakeover && !params2.server_no_context_takeover) {
          throw new Error('Missing parameter "server_no_context_takeover"');
        }
        if (!params2.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params2.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params2.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        if (typeof this._options.serverMaxWindowBits === "number" && (!params2.server_max_window_bits || params2.server_max_window_bits > this._options.serverMaxWindowBits)) {
          throw new Error('Missing or invalid parameter "server_max_window_bits"');
        }
        return params2;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params2) => {
          Object.keys(params2).forEach((key) => {
            let value = params2[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                if (!windowBitsRegex.test(value)) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = +value;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = +value;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params2[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          if (!this._inflate) {
            return;
          }
          const concat = fin ? bufferUtil.concat : bufferUtil.concatSlow;
          const data2 = concat(this._inflate[kBuffers], this._inflate[kTotalLength]);
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module2.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this.removeListener("data", inflateOnData);
      this.removeListener("error", inflateOnError);
      this.on("error", NOOP);
      this.close();
      this[kPerMessageDeflate]._inflate = null;
      const err = new RangeError("Max payload size exceeded");
      err.code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      err[kStatusCode] = 1009;
      this[kCallback](err);
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/ws/lib/validation.js"(exports2, module2) {
    "use strict";
    var { isUtf8 } = require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module2.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module2.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = require("utf-8-validate");
        module2.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/ws/lib/receiver.js"(exports2, module2) {
    "use strict";
    var { Writable } = require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._headIndex = 0;
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
          cb();
          return;
        }
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        const head = this._buffers[this._headIndex];
        if (n === head.length) {
          this._headIndex++;
          if (!this._fin && !this._compressed && this._state === GET_DATA && head.length !== head.buffer.byteLength) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(head);
            return dst2;
          }
          return head;
        }
        if (n < head.length) {
          this._buffers[this._headIndex] = new FastBuffer(
            head.buffer,
            head.byteOffset + n,
            head.length - n
          );
          if (!this._fin && !this._compressed && this._state === GET_DATA) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(new Uint8Array(head.buffer, head.byteOffset, n));
            return dst2;
          }
          return new FastBuffer(head.buffer, head.byteOffset, n);
        }
        let dst;
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          dst = Buffer.allocUnsafeSlow(n);
        } else {
          dst = Buffer.allocUnsafe(n);
        }
        do {
          const buf = this._buffers[this._headIndex];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(buf, offset);
            this._headIndex++;
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[this._headIndex] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Flushes already consumed buffers.
       *
       * @private
       */
      flushConsumedBuffers() {
        if (this._headIndex === 0) return;
        this._buffers.splice(0, this._headIndex);
        this._headIndex = 0;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this.flushConsumedBuffers();
              this._loop = false;
              return;
          }
        } while (this._loop);
        this.flushConsumedBuffers();
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        let buf = this._buffers[this._headIndex];
        if (buf.length > 2) {
          this._bufferedBytes -= 2;
          this._buffers[this._headIndex] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + 2,
            buf.length - 2
          );
        } else {
          buf = this.consume(2);
        }
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module2.exports = Receiver2;
  }
});

// node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/ws/lib/sender.js"(exports2, module2) {
    "use strict";
    var { Duplex } = require("stream");
    var { randomFillSync } = require("crypto");
    var {
      types: { isUint8Array }
    } = require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = /* @__PURE__ */ Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT2 = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT2;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT2) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT2) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT2) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT2) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT2) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT2) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT2) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT2;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT2;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT2 && this._queue.length) {
          const params2 = this._queue.shift();
          this._bufferedBytes -= params2[3][kByteLength];
          Reflect.apply(params2[0], this, params2.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params2) {
        this._bufferedBytes += params2[3][kByteLength];
        this._queue.push(params2);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module2.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params2 = sender._queue[i];
        const callback = params2[params2.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/ws/lib/event-target.js"(exports2, module2) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = /* @__PURE__ */ Symbol("kCode");
    var kData = /* @__PURE__ */ Symbol("kData");
    var kError = /* @__PURE__ */ Symbol("kError");
    var kMessage = /* @__PURE__ */ Symbol("kMessage");
    var kReason = /* @__PURE__ */ Symbol("kReason");
    var kTarget = /* @__PURE__ */ Symbol("kTarget");
    var kType = /* @__PURE__ */ Symbol("kType");
    var kWasClean = /* @__PURE__ */ Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module2.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/ws/lib/extension.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function push2(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params2 = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push2(offers, name, params2);
              params2 = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push2(params2, header.slice(start, end), true);
            if (code === 44) {
              push2(offers, extensionName, params2);
              params2 = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push2(params2, paramName, value);
            if (code === 44) {
              push2(offers, extensionName, params2);
              params2 = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push2(offers, token, params2);
      } else {
        if (paramName === void 0) {
          push2(params2, token, true);
        } else if (mustUnescape) {
          push2(params2, paramName, token.replace(/\\/g, ""));
        } else {
          push2(params2, paramName, token);
        }
        push2(offers, extensionName, params2);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params2) => {
          return [extension2].concat(
            Object.keys(params2).map((k) => {
              let values = params2[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module2.exports = { format, parse };
  }
});

// node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/ws/lib/websocket.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var https = require("https");
    var http2 = require("http");
    var net = require("net");
    var querystring = require("querystring");
    var tls = require("tls");
    var { randomBytes: randomBytes10, createHash: createHash6 } = require("crypto");
    var { Duplex, Readable } = require("stream");
    var { URL: URL2 } = require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = /* @__PURE__ */ Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module2.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes10(16).toString("base64");
      const request = isSecure ? https.request : http2.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username2 = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username2}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        try {
          req = websocket._req = request(opts);
        } catch (err) {
          if (websocket._redirects === 0) throw err;
          emitErrorAndClose(websocket, err);
          return;
        }
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("information", (info) => {
        if (req[kAborted]) return;
        abortHandshake(
          websocket,
          req,
          `Unexpected server response: ${info.statusCode}`
        );
      });
      req.on("response", (res) => {
        if (req[kAborted]) return;
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        if (req[kAborted]) return;
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest4 = createHash6("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest4) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/ws/lib/stream.js"(exports2, module2) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open3() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open3() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module2.exports = createWebSocketStream2;
  }
});

// node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/ws/lib/subprotocol.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module2.exports = { parse };
  }
});

// node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/ws/lib/websocket-server.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var http2 = require("http");
    var { Duplex } = require("stream");
    var { createHash: createHash6 } = require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http2.createServer((req, res) => {
            const body = http2.STATUS_CODES[426];
            res.writeHead(426, {
              Connection: "Upgrade",
              "Content-Length": body.length,
              "Content-Type": "text/plain",
              Upgrade: "websocket"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message, {
            Allow: "GET"
          });
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== "13" && version !== "8") {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest4 = createHash6("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest4}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params2 = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params2]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module2.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http2.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http2.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// chat/server/main.js
var import_node_fs4 = require("node:fs");
var import_node_crypto9 = require("node:crypto");
var import_node_path4 = require("node:path");

// chat/server/app.js
var import_node_http = __toESM(require("node:http"), 1);
var import_node_zlib = require("node:zlib");
var import_node_fs2 = require("node:fs");
var import_node_crypto8 = require("node:crypto");
var import_node_path2 = require("node:path");
var import_node_os = require("node:os");

// chat/server/db.js
var import_node_sqlite = require("node:sqlite");
var migrations = [`
create table users(id integer primary key,username text not null unique collate nocase,display text not null,password text not null,bio text not null default '',color integer not null default 0,created integer not null);
create table sessions(hash text primary key,user_id integer not null references users on delete cascade,created integer not null,seen integer not null,agent text not null default '');
create index sessions_user on sessions(user_id);
create table servers(id integer primary key,name text not null,owner_id integer not null references users);
create table members(server_id integer not null references servers on delete cascade,user_id integer not null references users on delete cascade,joined integer not null,primary key(server_id,user_id)) without rowid;
create index members_user on members(user_id);
create table roles(id integer primary key,server_id integer not null references servers on delete cascade,name text not null,color text not null default '',position integer not null,perms integer not null,everyone integer not null default 0);
create index roles_server on roles(server_id);
create table member_roles(role_id integer not null references roles on delete cascade,server_id integer not null,user_id integer not null,primary key(role_id,user_id),foreign key(server_id,user_id) references members on delete cascade) without rowid;
create index member_roles_member on member_roles(server_id,user_id);
create table channels(id integer primary key,server_id integer references servers on delete cascade,kind text not null check(kind in('text','voice','category','dm','group')),name text not null default '',topic text not null default '',parent_id integer references channels on delete set null,position integer not null default 0,last_message integer not null default 0);
create index channels_server on channels(server_id);
create table channel_overrides(channel_id integer not null references channels on delete cascade,role_id integer not null references roles on delete cascade,allow integer not null default 0,deny integer not null default 0,primary key(channel_id,role_id)) without rowid;
create table recipients(channel_id integer not null references channels on delete cascade,user_id integer not null references users on delete cascade,primary key(channel_id,user_id)) without rowid;
create index recipients_user on recipients(user_id);
create table messages(id integer primary key,channel_id integer not null references channels on delete cascade,author_id integer not null references users,content text not null,reply_to integer,edited integer,pinned integer not null default 0,nonce text);
create index messages_channel on messages(channel_id,id);
create table reactions(message_id integer not null references messages on delete cascade,emoji text not null,user_id integer not null references users on delete cascade,created integer not null,primary key(message_id,emoji,user_id)) without rowid;
create table reads(user_id integer not null references users on delete cascade,channel_id integer not null references channels on delete cascade,message_id integer not null,primary key(user_id,channel_id)) without rowid;
create table mentions(message_id integer not null references messages on delete cascade,user_id integer not null references users on delete cascade,channel_id integer not null,primary key(user_id,channel_id,message_id)) without rowid;
create index mentions_message on mentions(message_id);
create table invites(code text primary key,server_id integer not null references servers on delete cascade,creator_id integer not null references users,expires integer,max_uses integer,uses integer not null default 0);
create table bans(server_id integer not null references servers on delete cascade,user_id integer not null references users on delete cascade,reason text not null default '',primary key(server_id,user_id)) without rowid;
`, `
create table relations(user_id integer not null references users on delete cascade,other_id integer not null references users on delete cascade,kind text not null,primary key(user_id,other_id)) without rowid;
create table audit(id integer primary key,server_id integer not null references servers on delete cascade,user_id integer not null references users,action text not null,detail text not null,time integer not null);
create index audit_server on audit(server_id,id);
`, `
create table files(id text primary key,user_id integer not null references users on delete cascade,kind text not null,channel_id integer references channels on delete cascade,message_id integer references messages on delete cascade,name text not null,type text not null,size integer not null,width integer,height integer,position integer not null default 0,created integer not null);
create index files_message on files(message_id);create index files_user on files(user_id);create index files_channel on files(channel_id);
alter table users add column avatar text;alter table servers add column icon text;
create virtual table messages_fts using fts5(content,content='messages',content_rowid='id',tokenize='unicode61 remove_diacritics 2');
create trigger messages_fts_add after insert on messages begin insert into messages_fts(rowid,content) values(new.id,new.content);end;
create trigger messages_fts_remove after delete on messages begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);end;
create trigger messages_fts_edit after update of content on messages begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);insert into messages_fts(rowid,content) values(new.id,new.content);end;
insert into messages_fts(messages_fts) values('rebuild');
`, `
alter table channels add column thread_of integer;create unique index channels_thread on channels(thread_of) where thread_of is not null;create index channels_parent on channels(parent_id);
alter table users add column status text not null default 'online';alter table users add column note text not null default '';
create table emojis(id integer primary key,server_id integer not null references servers on delete cascade,name text not null,file_id text not null,unique(server_id,name));
`, `
create table notify(user_id integer not null references users on delete cascade,scope integer not null,level text not null,until integer,primary key(user_id,scope)) without rowid;create index notify_scope on notify(scope);
`, `
create table settings(key text primary key,value text not null) without rowid;
create table push(endpoint text primary key,user_id integer not null references users on delete cascade,session text not null references sessions(hash) on delete cascade,p256dh text not null,auth text not null,created integer not null);create index push_user on push(user_id);create index push_session on push(session);
`, `
create table timeouts(server_id integer not null references servers on delete cascade,user_id integer not null references users on delete cascade,until integer not null,primary key(server_id,user_id)) without rowid;
alter table channels add column slow integer not null default 0;
`, `
create table polls(message_id integer primary key references messages on delete cascade,options text not null,multi integer not null,closes integer not null);
create table votes(message_id integer not null references polls on delete cascade,user_id integer not null references users on delete cascade,option integer not null,primary key(message_id,user_id,option)) without rowid;create index votes_user on votes(user_id);
`, `
create table events(id integer primary key,server_id integer not null references servers on delete cascade,created_by integer not null references users,name text not null,details text not null,place integer references channels on delete set null,starts integer not null,told integer not null default 0);create index events_server on events(server_id,starts);create index events_told on events(told,starts);
create table going(event_id integer not null references events on delete cascade,user_id integer not null references users on delete cascade,primary key(event_id,user_id)) without rowid;create index going_user on going(user_id);
create table forwards(message_id integer primary key references messages on delete cascade,author_id integer not null references users);
`, `
create table totp(user_id integer primary key references users on delete cascade,secret text not null,active integer not null,last integer not null);
create table recovery(user_id integer not null references users on delete cascade,hash text not null,primary key(user_id,hash)) without rowid;
`, `
create table webhooks(user_id integer primary key references users,channel_id integer not null references channels on delete cascade,created_by integer not null references users,hash text not null,used integer not null);create index webhooks_channel on webhooks(channel_id);
`, `
create table sounds(id integer primary key,server_id integer not null references servers on delete cascade,name text not null,file_id text not null);create index sounds_server on sounds(server_id);
`, `
alter table members add column nick text;
`, `
create table saved(user_id integer not null references users on delete cascade,message_id integer not null references messages on delete cascade,created integer not null,primary key(user_id,message_id)) without rowid;
create index saved_message on saved(message_id);
`, `
create table keys(user_id integer not null references users on delete cascade,fingerprint text not null,public text not null,vault text not null,current integer not null,created integer not null,primary key(user_id,fingerprint)) without rowid;
alter table messages add column sealed integer not null default 0;
drop trigger messages_fts_add;drop trigger messages_fts_remove;drop trigger messages_fts_edit;
create trigger messages_fts_add after insert on messages when new.sealed=0 begin insert into messages_fts(rowid,content) values(new.id,new.content);end;
create trigger messages_fts_remove after delete on messages when old.sealed=0 begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);end;
create trigger messages_fts_forget after update of content on messages when old.sealed=0 begin insert into messages_fts(messages_fts,rowid,content) values('delete',old.id,old.content);end;
create trigger messages_fts_edit after update of content on messages when new.sealed=0 begin insert into messages_fts(rowid,content) values(new.id,new.content);end;
`, `
-- Webhooks used to stay after their creator left the server. This removes the ones already left behind.
delete from webhooks where not exists(select 1 from channels c join members m on m.server_id=c.server_id where c.id=webhooks.channel_id and m.user_id=webhooks.created_by);
`, `
-- An invite can lead straight to one channel.
alter table invites add column channel_id integer references channels on delete set null;
`, `
-- Who may start a conversation with me, and who may ask to be my friend.
alter table users add column dms integer not null default 1;alter table users add column requests integer not null default 1;
`];
function open(path) {
  const db = new import_node_sqlite.DatabaseSync(path);
  db.exec("pragma journal_mode=wal;pragma synchronous=normal;pragma foreign_keys=on;pragma busy_timeout=3000");
  const cache = /* @__PURE__ */ new Map();
  const prep = (sql) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, s = db.prepare(sql));
    return s;
  };
  let depth = 0;
  const api = {
    get: (sql, ...a) => prep(sql).get(...a),
    all: (sql, ...a) => prep(sql).all(...a),
    run: (sql, ...a) => prep(sql).run(...a),
    // Synchronous on purpose: no other request can interleave inside a transaction.
    tx(fn) {
      if (depth) return fn();
      db.exec("begin immediate");
      depth++;
      try {
        const r = fn();
        db.exec("commit");
        return r;
      } catch (e) {
        db.exec("rollback");
        throw e;
      } finally {
        depth--;
      }
    },
    close() {
      cache.clear();
      db.close();
    }
  };
  let version = api.get("pragma user_version").user_version;
  if (version > migrations.length) {
    db.close();
    throw Error("This database was created by a newer version of the app");
  }
  if (version === 13 && api.get("select 1 from sqlite_master where name='keys'")) api.tx(() => {
    db.exec(migrations[12]);
    db.exec(migrations[13]);
    db.exec("pragma user_version=" + (version = 15));
  });
  for (; version < migrations.length; version++) api.tx(() => {
    db.exec(migrations[version]);
    db.exec("pragma user_version=" + (version + 1));
  });
  const epoch = Date.UTC(2026, 0, 1);
  let last = Math.max(...["users", "servers", "roles", "channels", "messages"].map((t) => api.get(`select coalesce(max(id),0) m from ${t}`).m));
  api.id = () => last = Math.max(last + 1, (Date.now() - epoch) * 4096);
  api.time = (id) => Math.floor(id / 4096) + epoch;
  return api;
}

// chat/server/errors.js
var Fail = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
var need = (ok, status, message) => {
  if (!ok) throw new Fail(status, message);
};
function text(value, name, { min = 1, max }) {
  need(typeof value === "string", 400, name + " must be text");
  const s = value.trim();
  need(s.length >= min, 400, min > 1 ? `${name} needs at least ${min} characters` : name + " is required");
  need(s.length <= max, 400, `${name} can have at most ${max} characters`);
  return s;
}
function int(value, name, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  need(Number.isSafeInteger(value) && value >= min && value <= max, 400, name + " is not valid");
  return value;
}

// chat/server/perms.js
var P = { VIEW: 1, SEND: 2, MANAGE_MESSAGES: 4, MANAGE_CHANNELS: 8, MANAGE_SERVER: 16, MANAGE_ROLES: 32, KICK: 64, BAN: 128, INVITE: 256, CONNECT: 512, STREAM: 1024, MENTION_ALL: 2048, ADMIN: 4096, ATTACH: 8192 };
var ALL = Object.values(P).reduce((a, b) => a | b, 0);
var DEFAULT = P.VIEW | P.SEND | P.INVITE | P.CONNECT | P.STREAM | P.ATTACH;
var DIRECT = P.VIEW | P.SEND | P.CONNECT | P.STREAM | P.ATTACH;
function permissions(db) {
  const cache = /* @__PURE__ */ new Map();
  const memo = (key, fn) => {
    let v = cache.get(key);
    if (v === void 0) {
      if (cache.size > 5e4) cache.clear();
      cache.set(key, v = fn());
    }
    return v;
  };
  const roleIds = (user, server2) => memo(`r${user}:${server2}`, () => db.all("select id,perms,position from roles where server_id=? and (everyone=1 or id in(select role_id from member_roles where server_id=? and user_id=?))", server2, server2, user));
  const inServer = (user, server2) => memo(`s${user}:${server2}`, () => {
    const s = db.get("select owner_id from servers s join members m on m.server_id=s.id where s.id=? and m.user_id=?", server2, user);
    if (!s) return 0;
    if (s.owner_id === user) return ALL;
    const bits = roleIds(user, server2).reduce((a, r) => a | r.perms, 0);
    return bits & P.ADMIN ? ALL : bits;
  });
  const inChannel = (user, channel2) => memo(`c${user}:${channel2}`, () => {
    const c = db.get("select id,server_id,kind,parent_id,thread_of from channels where id=?", channel2);
    if (!c) return 0;
    if (!c.server_id) {
      if (!db.get("select 1 from recipients where channel_id=? and user_id=?", channel2, user)) return 0;
      const blocked = c.kind === "dm" && db.get("select 1 from recipients r join relations x on x.kind='block' and ((x.user_id=?1 and x.other_id=r.user_id) or (x.user_id=r.user_id and x.other_id=?1)) where r.channel_id=?2 and r.user_id<>?1", user, channel2);
      return blocked ? P.VIEW : DIRECT;
    }
    if (c.thread_of) return c.parent_id ? inChannel(user, c.parent_id) : 0;
    const base = inServer(user, c.server_id);
    if (!base || base === ALL) return base;
    const mine = new Map(roleIds(user, c.server_id).map((r) => [r.id, r]));
    const everyone = db.get("select id from roles where server_id=? and everyone=1", c.server_id).id;
    let bits = base, allow = 0, deny = 0;
    for (const o of db.all("select role_id,allow,deny from channel_overrides where channel_id=?", channel2)) {
      if (o.role_id === everyone) bits = bits & ~o.deny | o.allow;
      else if (mine.has(o.role_id)) {
        allow |= o.allow;
        deny |= o.deny;
      }
    }
    bits = bits & ~deny | allow;
    return bits & P.VIEW ? bits : 0;
  });
  const newcomer = (id) => {
    const c = db.get("select server_id from channels where id=? and kind in('text','voice') and thread_of is null", id);
    if (!c?.server_id) return false;
    const r = db.get("select r.perms,o.allow,o.deny from roles r left join channel_overrides o on o.role_id=r.id and o.channel_id=? where r.server_id=? and r.everyone=1", id, c.server_id);
    return !!(r.perms & P.ADMIN || (r.perms & ~(r.deny ?? 0) | (r.allow ?? 0)) & P.VIEW);
  };
  const until = (user, server2) => memo(`t${user}:${server2}`, () => db.get("select until from timeouts where server_id=? and user_id=?", server2, user)?.until ?? 0);
  const calm = (user, server2, bits) => bits && bits !== ALL && until(user, server2) > Date.now() ? bits & P.VIEW : bits;
  const home = (channel2) => memo("h" + channel2, () => db.get("select server_id from channels where id=?", channel2)?.server_id ?? 0);
  const server = (user, id) => calm(user, id, inServer(user, id)), channel = (user, id) => {
    const b = inChannel(user, id), s = b && home(id);
    return s ? calm(user, s, b) : b;
  };
  return {
    clear: () => cache.clear(),
    memo,
    server,
    channel,
    newcomer,
    timeout: (user, server2) => {
      const t = until(user, server2);
      return t > Date.now() ? t : 0;
    },
    // Highest role position. Owners outrank everyone.
    rank: (user, server2) => db.get("select 1 from servers where id=? and owner_id=?", server2, user) ? Infinity : Math.max(0, ...roleIds(user, server2).map((r) => r.position)),
    needServer(user, server2, bit) {
      const b = calm(user, server2, inServer(user, server2));
      need(inServer(user, server2), 404, "Server not found");
      need((b & bit) === bit, 403, "You do not have permission to do that");
      return b;
    },
    // Hidden channels answer exactly like missing ones.
    needChannel(user, id, bit = P.VIEW) {
      const b = channel(user, id);
      need(b & P.VIEW, 404, "Channel not found");
      need((b & bit) === bit, 403, "You do not have permission to do that");
      return b;
    }
  };
}

// chat/server/auth.js
var import_node_crypto = require("node:crypto");
var import_node_util = require("node:util");
var derive = (0, import_node_util.promisify)(import_node_crypto.scrypt);
var params = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
var DAY = 864e5;
var LIFE = 30 * DAY;
var digest = (t) => (0, import_node_crypto.createHash)("sha256").update(t).digest("base64url");
async function hashPassword(password) {
  const salt = (0, import_node_crypto.randomBytes)(16);
  return `scrypt$${params.N}$${salt.toString("base64url")}$${(await derive(password.normalize("NFKC"), salt, 32, params)).toString("base64url")}`;
}
async function verify(password, stored) {
  if (!stored.startsWith("scrypt$")) return false;
  const [, N, salt, key] = stored.split("$"), expected = Buffer.from(key, "base64url");
  return (0, import_node_crypto.timingSafeEqual)(await derive(password.normalize("NFKC"), Buffer.from(salt, "base64url"), 32, { ...params, N: +N }), expected);
}
var passwordRule = (p) => {
  need(typeof p === "string" && p.length >= 10, 400, "Password needs at least 10 characters");
  need(p.length <= 200, 400, "Password can have at most 200 characters");
  return p;
};
function username(value) {
  const name = text(value, "Username", { min: 2, max: 32 });
  need(/^[a-z0-9_.]+$/i.test(name), 400, "Usernames can use letters, numbers, dots and underscores");
  need(!["everyone", "here"].includes(name.toLowerCase()), 400, "That username is reserved");
  return name.toLowerCase();
}
function auth(db) {
  const decoy = hashPassword((0, import_node_crypto.randomBytes)(12).toString("hex"));
  return {
    async check(name, password) {
      const user = typeof name === "string" ? db.get("select id,password from users where username=?", name.trim()) : void 0;
      const ok = await verify(typeof password === "string" ? password.slice(0, 200) : "", user?.password ?? await decoy);
      need(user && ok, 401, "Wrong username or password");
      return user.id;
    },
    confirm: async (id, password) => need(typeof password === "string" && await verify(password.slice(0, 200), db.get("select password from users where id=?", id).password), 403, "Wrong password"),
    issue(user, agent = "") {
      const token = (0, import_node_crypto.randomBytes)(32).toString("base64url"), now = Date.now();
      db.run("delete from sessions where seen<?", now - LIFE);
      db.run("insert into sessions(hash,user_id,created,seen,agent) values(?,?,?,?,?)", digest(token), user, now, now, String(agent).slice(0, 200));
      return token;
    },
    session(token) {
      if (typeof token !== "string" || token.length !== 43) return;
      const hash = digest(token), s = db.get("select user_id,seen from sessions where hash=?", hash), now = Date.now();
      if (!s || s.seen < now - LIFE) return;
      if (now - s.seen > DAY / 24) db.run("update sessions set seen=? where hash=?", now, hash);
      return { user: s.user_id, hash };
    }
  };
}

// chat/server/limits.js
function limiter(now = Date.now) {
  const buckets = /* @__PURE__ */ new Map();
  function take(key, count, seconds, explain) {
    const t = now(), b = buckets.get(key) ?? { tokens: count, at: t, full: 0 };
    b.tokens = Math.min(count, b.tokens + (t - b.at) / 1e3 * count / seconds);
    b.at = t;
    b.full = t + seconds * 1e3;
    buckets.set(key, b);
    if (b.tokens < 1) throw new Fail(429, explain ? explain(Math.ceil((1 - b.tokens) * seconds / count)) : "Too many requests. Try again in a moment.");
    b.tokens--;
  }
  const sweep = setInterval(() => {
    const t = now();
    for (const [k, b] of buckets) if (b.full < t) buckets.delete(k);
  }, 6e4);
  sweep.unref();
  return { take, stop: () => clearInterval(sweep) };
}

// node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// chat/server/gateway.js
function gateway({ db, perms, snapshot, onMessage, onOffline, beforeSync, every = 25e3 }) {
  const wss = new import_websocket_server.default({ noServer: true, maxPayload: 128 * 1024, perMessageDeflate: { threshold: 2048, serverNoContextTakeover: true, clientNoContextTakeover: true, concurrencyLimit: 4 } }), users = /* @__PURE__ */ new Map();
  let closed = false;
  const online = (user) => users.has(user), unseen = /* @__PURE__ */ new Set(), visible = (user) => users.has(user) && !unseen.has(user);
  function push2(c, raw3) {
    if (c.readyState !== 1) return;
    if (c.bufferedAmount > 4 * 1024 * 1024) return c.terminate();
    c.send(raw3);
  }
  const raw2 = (type, data) => JSON.stringify({ type, data });
  const toUsers = (ids, type, data) => {
    const body = raw2(type, data);
    for (const id of new Set(ids)) for (const c of users.get(id) ?? []) push2(c, body);
  };
  const membersOf = (server) => db.all("select user_id from members where server_id=?", server).map((r) => r.user_id);
  const audience = (channel) => [...users.keys()].filter((u) => perms.channel(u, channel) & P.VIEW);
  const peersOf = (user) => db.all("select distinct b.user_id id from members a join members b on a.server_id=b.server_id where a.user_id=?1 union select b.user_id from recipients a join recipients b on a.channel_id=b.channel_id where a.user_id=?1 union select other_id from relations where user_id=?1 and kind='friend'", user).map((r) => r.id);
  const stale = /* @__PURE__ */ new Set();
  let syncing = false;
  function refresh() {
    if (closed) return;
    const until = Date.now() + 8;
    for (const id of stale) {
      stale.delete(id);
      const set = users.get(id);
      if (set?.size) {
        const body = raw2("sync", snapshot(id));
        for (const c of set) push2(c, body);
      }
      if (Date.now() >= until) break;
    }
    if (stale.size) setImmediate(refresh);
    else syncing = false;
  }
  const api = {
    wss,
    online,
    visible,
    hidden: (user, on) => on ? unseen.add(user) : unseen.delete(user),
    connections: (user) => [...users.get(user) ?? []],
    toUsers,
    audience,
    membersOf,
    peersOf,
    toChannel: (channel, type, data) => toUsers(audience(channel), type, data),
    toServer: (server, type, data) => toUsers(membersOf(server), type, data),
    // Structure changed: each person gets a fresh view limited to what they may see.
    // Views are built in short slices, so a large server never blocks everyone's messages.
    resync(ids) {
      beforeSync?.();
      for (const id of ids) if (users.has(id)) stale.add(id);
      if (!syncing && stale.size) {
        syncing = true;
        setImmediate(refresh);
      }
    },
    drop(user, hash) {
      for (const c of [...users.get(user) ?? []]) if (!hash || c.session === hash) c.close(4001, "Signed out");
    },
    accept(req, socket, head, session) {
      wss.handleUpgrade(req, socket, head, (c) => {
        c.user = session.user;
        c.session = session.hash;
        c.alive = true;
        c.budget = 60;
        const first = !online(c.user);
        if (first) {
          users.set(c.user, /* @__PURE__ */ new Set());
          if (db.get("select status from users where id=?", c.user).status === "invisible") unseen.add(c.user);
        }
        users.get(c.user).add(c);
        c.on("pong", () => c.alive = true);
        c.on("error", () => c.terminate());
        c.on("message", (data) => {
          if (--c.budget < 0) return c.close(4008, "Too many messages");
          try {
            onMessage?.(c, JSON.parse(data));
          } catch {
            c.close(4e3, "Bad message");
          }
        });
        c.on("close", () => {
          if (closed) return;
          const set = users.get(c.user);
          set?.delete(c);
          onOffline?.(c);
          if (set && !set.size) {
            users.delete(c.user);
            if (!unseen.delete(c.user)) toUsers(peersOf(c.user), "presence", { user: c.user, online: false });
          }
        });
        push2(c, raw2("ready", snapshot(c.user)));
        push2(c, raw2("beat", every));
        if (first && visible(c.user)) toUsers(peersOf(c.user).filter((u) => u !== c.user), "presence", { user: c.user, online: true });
      });
    },
    close() {
      closed = true;
      clearInterval(beat);
      clearInterval(topUp);
      for (const c of wss.clients) c.terminate();
      wss.close();
    }
  };
  const beat = setInterval(() => {
    for (const c of wss.clients) {
      if (!c.alive) c.terminate();
      else {
        c.alive = false;
        c.ping();
        push2(c, raw2("beat", every));
      }
    }
  }, every);
  const topUp = setInterval(() => {
    for (const c of wss.clients) c.budget = Math.min(240, c.budget + 60);
  }, 1e3);
  beat.unref();
  topUp.unref();
  return api;
}

// chat/server/api.js
var import_node_crypto2 = require("node:crypto");

// chat/server/keys.js
var MAX = 4e4;
var isPrivate = (kind) => kind === "dm" || kind === "group";
function sealed(value) {
  need(typeof value === "string", 400, "Direct messages are end-to-end encrypted now. Reload the app to update it.");
  need(value.length >= 64 && value.length <= MAX && /^[\w-]+$/.test(value) && [193, 132, 133].includes(Buffer.from(value.slice(0, 4), "base64url")[0]), 400, "That message is not encrypted correctly");
  return value;
}
function keys(ctx) {
  const { db, route, limits, auth: auth2 } = ctx;
  const current = (user) => db.get("select fingerprint,public,vault from keys where user_id=? and current=1", user);
  ctx.extend.push((user, out) => {
    const people = [...new Set(out.channels.filter((c) => !c.server).flatMap((c) => c.recipients))];
    return { key: current(user)?.fingerprint ?? null, keys: Object.fromEntries(db.all("select user_id,fingerprint from keys where current=1 and user_id in(select value from json_each(?))", JSON.stringify(people)).map((k) => [k.user_id, k.fingerprint])) };
  });
  route("GET", "/me/key", ({ user }) => {
    const k = current(user);
    need(k, 404, "No key yet");
    return { body: k };
  });
  route("PUT", "/me/key", async ({ user, body }) => {
    limits.take("key:" + user, 10, 3600);
    const { fingerprint, vault } = body, open3 = body.public;
    need(typeof fingerprint === "string" && /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(fingerprint) && [open3, vault].every((v) => typeof v === "string" && v.length >= 64 && v.length <= 8192 && /^[\w-]+$/.test(v)), 400, "That key is not valid");
    const free = () => need(!current(user), 409, "This account already has a key");
    if (body.replace === true) {
      limits.take("password:" + user, 5, 300);
      await auth2.confirm(user, body.password);
    } else free();
    db.tx(() => {
      if (body.replace !== true) free();
      db.run("update keys set current=0,vault='' where user_id=?", user);
      db.run("insert into keys values(?,?,?,?,1,?) on conflict do update set current=1,vault=excluded.vault", user, fingerprint, open3, vault, Date.now());
    });
    ctx.gateway.resync([user, ...db.all("select distinct b.user_id id from recipients a join recipients b on a.channel_id=b.channel_id where a.user_id=?", user).map((r) => r.id)]);
    return { body: {} };
  });
  route("GET", "/users/:user/keys", ({ user, p }) => {
    limits.take("keys:" + user, 300, 60);
    return { body: { keys: db.all("select fingerprint,public,current from keys where user_id=? order by created desc limit 20", p.user).map((k) => ({ ...k, current: !!k.current })) } };
  });
}

// chat/server/api.js
var publicUser = "id,username,display,bio,color,avatar,note,case when status='invisible' then 'online' else status end status,case when username like 'hook:%' then 1 end bot";
function build({ db, perms, auth: auth2, limits, config }) {
  const routes = [];
  const route = (method, path, fn, open3 = false) => routes.push({ method, open: open3, fn, match: new RegExp("^/api" + path.replace(/:(\w+)/g, (_, n) => `(?<${n}>[^/]+)`) + "$") });
  const ctx = { db, perms, route };
  const getUser = (id) => db.get(`select ${publicUser} from users where id=?`, id);
  const marks = (n) => Array(n).fill("?").join(",");
  function snapshot(user) {
    const servers = db.all("select s.id,s.name,s.icon,s.owner_id owner from servers s join members m on m.server_id=s.id where m.user_id=? order by m.joined,s.id", user).map((s) => ({
      ...s,
      perms: perms.server(user, s.id),
      roles: perms.memo("roles" + s.id, () => db.all("select id,name,color,position,perms,everyone from roles where server_id=? order by position desc,id", s.id)),
      members: perms.memo("members" + s.id, () => db.all("select m.user_id id,m.joined,m.nick,(select json_group_array(role_id) from member_roles r where r.server_id=m.server_id and r.user_id=m.user_id) roles from members m where server_id=?", s.id).map((m) => ({ ...m, roles: JSON.parse(m.roles) })))
    }));
    const rows = db.all("select id,server_id server,kind,name,topic,parent_id parent,position,last_message last,thread_of thread,slow from channels where server_id in(select server_id from members where user_id=?1) or id in(select channel_id from recipients where user_id=?1) order by position,id", user);
    const reads = new Map(db.all("select channel_id,message_id from reads where user_id=?", user).map((r) => [r.channel_id, r.message_id]));
    const pings = new Map(db.all("select m.channel_id,count(*) n from mentions m left join reads r on r.user_id=m.user_id and r.channel_id=m.channel_id where m.user_id=? and m.message_id>coalesce(r.message_id,0) group by m.channel_id", user).map((r) => [r.channel_id, r.n]));
    const channels = rows.map((c) => ({
      ...c,
      perms: perms.channel(user, c.id),
      read: reads.get(c.id) ?? 0,
      mentions: pings.get(c.id) ?? 0,
      ...c.server ? {} : { recipients: db.all("select user_id from recipients where channel_id=?", c.id).map((r) => r.user_id) }
    })).filter((c) => c.perms & P.VIEW);
    const people = /* @__PURE__ */ new Set([user, ...servers.flatMap((s) => s.members.map((m) => m.id)), ...channels.flatMap((c) => c.recipients ?? [])]);
    const out = { me: user, servers, channels, users: db.all(`select ${publicUser} from users where id in(select value from json_each(?))`, JSON.stringify([...people])), online: [...people].filter((id) => ctx.gateway.visible(id) || id === user), status: db.get("select status from users where id=?", user).status };
    for (const extend of ctx.extend) Object.assign(out, extend(user, out));
    return out;
  }
  ctx.extend = [];
  const shown = (r) => r.sealed ? { content: "", sealed: r.content } : { content: r.content };
  function hydrate(rows, viewer) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id), reactions = /* @__PURE__ */ new Map();
    for (const r of db.all(`select message_id,emoji,count(*) count,max(user_id=?) mine from reactions where message_id in(${marks(ids.length)}) group by message_id,emoji order by min(created)`, viewer, ...ids)) {
      if (!reactions.has(r.message_id)) reactions.set(r.message_id, []);
      reactions.get(r.message_id).push({ emoji: r.emoji, count: r.count, mine: !!r.mine });
    }
    const replies = [...new Set(rows.map((r) => r.reply_to).filter(Boolean))];
    const quoted = new Map(replies.length ? db.all(`select id,channel_id,author_id author,case when sealed then content else substr(content,1,200) end content,sealed from messages where id in(${marks(replies.length)})`, ...replies).map((r) => [r.id, r]) : []);
    const out = rows.map((r) => {
      const q = quoted.get(r.reply_to);
      return {
        id: r.id,
        channel: r.channel_id,
        author: r.author_id,
        ...shown(r),
        time: db.time(r.id),
        edited: r.edited ?? void 0,
        pinned: !!r.pinned || void 0,
        reactions: reactions.get(r.id) ?? [],
        reply: r.reply_to ? { id: r.reply_to, author: q?.author, ...q ? shown(q) : {} } : void 0
      };
    });
    for (const f of ctx.decorate) f(out, viewer);
    return out;
  }
  ctx.decorate = [];
  const message = (id) => db.get("select * from messages where id=?", id);
  function visibleMessage(user, id, bit = P.VIEW) {
    const m = message(id);
    need(m, 404, "Message not found");
    const bits = perms.channel(user, m.channel_id);
    need(bits & P.VIEW, 404, "Message not found");
    need((bits & bit) === bit, 403, "You do not have permission to do that");
    return m;
  }
  const authors = (rows) => {
    const ids = [...new Set(rows.flatMap((m) => [m.author, m.reply?.author]).filter(Boolean))];
    return ids.length ? db.all(`select ${publicUser} from users where id in(${marks(ids.length)})`, ...ids) : [];
  };
  function mentioned(content, channel, author) {
    const everyone = /(^|\s)@(everyone|here)\b/.test(content) && perms.channel(author, channel) & P.MENTION_ALL;
    const names = [...new Set([...content.matchAll(/(?<![\w.@])@([a-z0-9_.]{2,32})/gi)].map((m) => m[1].toLowerCase().replace(/[.]+$/, "")))].slice(0, 50);
    const c = db.get("select server_id from channels where id=?", channel);
    const pool = c.server_id ? db.all("select u.id,u.username from users u join members m on m.user_id=u.id where m.server_id=?", c.server_id) : db.all("select u.id,u.username from users u join recipients r on r.user_id=u.id where r.channel_id=?", channel);
    return pool.filter((u) => u.id !== author && (!c.server_id || everyone || names.includes(u.username)) && perms.channel(u.id, channel) & P.VIEW).map((u) => u.id);
  }
  function post(user, channel, body, fixed) {
    const bits = fixed ?? perms.needChannel(user, channel, P.VIEW | P.SEND), c = db.get("select kind from channels where id=?", channel);
    need(c.kind !== "category", 400, "Pick a channel to send messages in");
    const nonce = body.nonce === void 0 ? null : text(body.nonce, "Nonce", { max: 64 });
    const dup = nonce && db.get("select * from messages where channel_id=? and author_id=? and nonce=? and id>?", channel, user, nonce, db.id() - 6e5 * 4096);
    if (dup) return hydrate([dup], user)[0];
    for (const f of ctx.beforePost) f(user, channel, body, bits);
    const secret = isPrivate(c.kind);
    need(secret || body.sealed === void 0, 400, "Only direct messages are encrypted");
    const content = secret ? sealed(body.sealed) : text(body.content ?? "", "Message", { min: body.files?.length ? 0 : 1, max: 4e3 });
    if (body.reply !== void 0) need(message(int(body.reply, "Reply"))?.channel_id === channel, 400, "That message is no longer here");
    const slow = db.get("select coalesce(p.slow,c.slow) n from channels c left join channels p on c.thread_of is not null and p.id=c.parent_id where c.id=?", channel).n;
    if (slow && !(bits & (P.MANAGE_MESSAGES | P.MANAGE_CHANNELS))) limits.take(`slow:${user}:${channel}`, 1, slow, (n) => `Slow mode is on. Wait ${n < 60 ? n + (n === 1 ? " second" : " seconds") : Math.ceil(n / 60) + (n <= 60 ? " minute" : " minutes")}.`);
    const id = db.id(), targets = body.forward === void 0 ? mentioned(content, channel, user) : [];
    db.tx(() => {
      db.run("insert into messages(id,channel_id,author_id,content,sealed,reply_to,nonce) values(?,?,?,?,?,?,?)", id, channel, user, content, +secret, body.reply ?? null, nonce);
      for (const t of targets) db.run("insert into mentions(message_id,user_id,channel_id) values(?,?,?)", id, t, channel);
      db.run("update channels set last_message=? where id=?", id, channel);
      db.run("insert into reads values(?,?,?) on conflict do update set message_id=excluded.message_id", user, channel, id);
      for (const f of ctx.onPost) f(user, channel, id, body);
    });
    const m = hydrate([message(id)], 0)[0];
    ctx.gateway.toChannel(channel, "message", { message: m, user: getUser(user), mentions: targets, nonce: nonce ?? void 0 });
    for (const f of ctx.afterPost) f(m, targets);
    return m;
  }
  ctx.beforePost = [];
  ctx.onPost = [];
  ctx.afterPost = [];
  function invite(code) {
    const i = typeof code === "string" ? db.get("select * from invites where code=?", code) : void 0;
    need(i && (!i.expires || i.expires > Date.now()) && (!i.max_uses || i.uses < i.max_uses), 404, "This invite is invalid or has expired");
    return i;
  }
  function join5(user, i) {
    need(!db.get("select 1 from bans where server_id=? and user_id=?", i.server_id, user), 403, "You are banned from this server");
    if (db.get("select 1 from members where server_id=? and user_id=?", i.server_id, user)) return false;
    need(db.get("select count(*) n from members where user_id=?", user).n < 100, 400, "You have reached the 100 server limit");
    db.run("insert into members(server_id,user_id,joined) values(?,?,?)", i.server_id, user, Date.now());
    db.run("update invites set uses=uses+1 where code=?", i.code);
    db.run("insert into reads select ?,id,last_message from channels where server_id=? and thread_of is null on conflict do update set message_id=excluded.message_id", user, i.server_id);
    perms.clear();
    return true;
  }
  const joined = (server) => ctx.gateway.resync(ctx.gateway.membersOf(server));
  const empty = () => !db.get("select 1 from users");
  route("GET", "/setup", () => ({ first: empty(), open: config.open, code: !!config.setupCode && empty() }), true);
  route("POST", "/register", async ({ body, ip, agent }) => {
    limits.take("register:" + ip, 10, 3600);
    const name = username(body.username), password = passwordRule(body.password), display = text(body.display || name, "Display name", { max: 32 });
    const setup = typeof body.setup === "string" ? body.setup : "", hashed = (t) => (0, import_node_crypto2.createHash)("sha256").update(t).digest();
    const allowed = () => {
      if (empty() && config.setupCode) need((0, import_node_crypto2.timingSafeEqual)(hashed(setup), hashed(config.setupCode)), 403, "Enter the setup code that the server printed when it started");
      if (!empty() && (body.invite || !config.open)) {
        need(body.invite, 403, "You need an invite to create an account here");
        return invite(body.invite);
      }
    };
    allowed();
    const hash = await hashPassword(password), id = db.id();
    const server = db.tx(() => {
      const i = allowed();
      need(!db.get("select 1 from users where username=?", name), 409, "That username is taken");
      db.run("insert into users(id,username,display,password,color,created) values(?,?,?,?,?,?)", id, name, display, hash, Math.floor(Math.random() * 8), Date.now());
      if (i) join5(id, i);
      return i && { server: i.server_id, channel: i.channel_id ?? void 0 };
    });
    if (server) joined(server.server);
    return { status: 201, token: auth2.issue(id, agent), body: { user: getUser(id), ...server } };
  }, true);
  route("POST", "/login", async ({ body, ip, agent }) => {
    limits.take("login:" + ip, 20, 300);
    if (typeof body.username === "string") limits.take("login-name:" + body.username.trim().toLowerCase().slice(0, 40), 10, 300);
    const id = await auth2.check(body.username, body.password);
    if (!ctx.secondStep(id, body.code)) return { body: { code: true } };
    return { token: auth2.issue(id, agent), body: { user: getUser(id) } };
  }, true);
  route("POST", "/logout", ({ user, session }) => {
    db.run("delete from sessions where hash=?", session);
    ctx.gateway.drop(user, session);
    return { token: "", body: {} };
  });
  route("GET", "/me", ({ user }) => ({ body: { user: getUser(user) } }));
  route("PATCH", "/me", ({ user, body }) => {
    const old = getUser(user);
    db.run("update users set display=?,bio=?,color=? where id=?", body.display === void 0 ? old.display : text(body.display, "Display name", { max: 32 }), body.bio === void 0 ? old.bio : text(body.bio, "Bio", { min: 0, max: 300 }), body.color === void 0 ? old.color : int(body.color, "Color", { max: 7 }), user);
    if (body.note !== void 0) db.run("update users set note=? where id=?", text(body.note, "Status text", { min: 0, max: 80 }), user);
    if (body.status !== void 0) {
      need(["online", "idle", "dnd", "invisible"].includes(body.status), 400, "Status is not valid");
      const before = ctx.gateway.visible(user);
      db.run("update users set status=? where id=?", body.status, user);
      ctx.gateway.hidden(user, body.status === "invisible");
      const after = ctx.gateway.visible(user);
      if (before !== after) ctx.gateway.toUsers(ctx.gateway.peersOf(user).filter((u) => u !== user), "presence", { user, online: after });
      ctx.gateway.toUsers([user], "status", { status: body.status });
    }
    const now = getUser(user);
    ctx.gateway.toUsers([user, ...ctx.gateway.peersOf(user)], "user", now);
    return { body: { user: now } };
  });
  route("POST", "/me/password", async ({ user, body, session }) => {
    limits.take("password:" + user, 5, 300);
    await auth2.confirm(user, body.current);
    const hash = await hashPassword(passwordRule(body.password));
    db.run("update users set password=? where id=?", hash, user);
    const others = db.all("select hash from sessions where user_id=? and hash<>?", user, session);
    for (const s of others) {
      db.run("delete from sessions where hash=?", s.hash);
      ctx.gateway.drop(user, s.hash);
    }
    return { body: { signedOut: others.length } };
  });
  route("POST", "/servers", ({ user, body }) => {
    limits.take("server:" + user, 10, 3600);
    const name = text(body.name, "Server name", { max: 60 }), id = db.id();
    db.tx(() => {
      db.run("insert into servers(id,name,owner_id) values(?,?,?)", id, name, user);
      db.run("insert into members(server_id,user_id,joined) values(?,?,?)", id, user, Date.now());
      db.run("insert into roles(id,server_id,name,position,perms,everyone) values(?,?,?,0,?,1)", db.id(), id, "everyone", DEFAULT);
      const text2 = db.id(), voice2 = db.id();
      const add = (cid, kind, n, parent, pos) => db.run("insert into channels(id,server_id,kind,name,parent_id,position) values(?,?,?,?,?,?)", cid, id, kind, n, parent, pos);
      add(text2, "category", "Text channels", null, 0);
      add(voice2, "category", "Voice channels", null, 1);
      add(db.id(), "text", "general", text2, 0);
      add(db.id(), "voice", "Lounge", voice2, 0);
    });
    perms.clear();
    ctx.gateway.resync([user]);
    return { status: 201, body: { id } };
  });
  route("PATCH", "/servers/:server", ({ user, p, body }) => {
    perms.needServer(user, p.server, P.MANAGE_SERVER);
    db.run("update servers set name=? where id=?", text(body.name, "Server name", { max: 60 }), p.server);
    joined(p.server);
    return { body: {} };
  });
  route("DELETE", "/servers/:server", ({ user, p }) => {
    perms.needServer(user, p.server, 0);
    need(db.get("select owner_id from servers where id=?", p.server).owner_id === user, 403, "Only the owner can delete a server");
    const people = ctx.gateway.membersOf(p.server);
    for (const f of ctx.onServerDelete) f(p.server);
    db.run("delete from servers where id=?", p.server);
    perms.clear();
    ctx.gateway.resync(people);
    return { body: {} };
  });
  ctx.onServerDelete = [];
  ctx.onLeave = [];
  ctx.remove = (user, server) => {
    const people = ctx.gateway.membersOf(server);
    db.run("delete from members where server_id=? and user_id=?", server, user);
    perms.clear();
    for (const f of ctx.onLeave) f(user, server);
    ctx.gateway.resync(people);
  };
  route("DELETE", "/servers/:server/members/me", ({ user, p }) => {
    perms.needServer(user, p.server, 0);
    need(db.get("select owner_id from servers where id=?", p.server).owner_id !== user, 400, "Owners cannot leave. Hand the server to someone else first, or delete it.");
    ctx.remove(user, p.server);
    return { body: {} };
  });
  const parentIn = (value, server, kind) => {
    if (value === null || value === void 0) return null;
    need(kind !== "category", 400, "Categories cannot be nested");
    need(db.get("select 1 from channels where id=? and server_id=? and kind='category'", int(value, "Category"), server), 400, "Category not found");
    return value;
  };
  const channelName = (value, kind) => {
    const n = text(value, "Channel name", { max: 60 });
    return kind === "text" ? n.toLowerCase().replace(/\s+/g, "-") : n;
  };
  route("POST", "/servers/:server/channels", ({ user, p, body }) => {
    perms.needServer(user, p.server, P.MANAGE_CHANNELS);
    need(["text", "voice", "category"].includes(body.kind), 400, "Pick a channel type");
    need(db.get("select count(*) n from channels where server_id=? and thread_of is null", p.server).n < 200, 400, "This server has reached the 200 channel limit");
    const id = db.id(), name = channelName(body.name, body.kind), parent = parentIn(body.parent, p.server, body.kind);
    db.run("insert into channels(id,server_id,kind,name,parent_id,position) values(?,?,?,?,?,(select coalesce(max(position),-1)+1 from channels where server_id=? and parent_id is ?))", id, p.server, body.kind, name, parent, p.server, parent);
    if (body.private === true) {
      const everyone = db.get("select id from roles where server_id=? and everyone=1", p.server).id;
      db.run("insert into channel_overrides values(?,?,0,?)", id, everyone, P.VIEW);
      const own = perms.server(user, p.server) !== ALL && db.get("select r.id from roles r join member_roles m on m.role_id=r.id where r.server_id=? and m.user_id=? order by position desc limit 1", p.server, user);
      if (own) db.run("insert into channel_overrides values(?,?,?,0)", id, own.id, P.VIEW);
    }
    perms.clear();
    joined(p.server);
    return { status: 201, body: { id } };
  });
  const serverChannel = (user, id, bit) => {
    perms.needChannel(user, id, bit);
    const c = db.get("select * from channels where id=?", id);
    need(c.server_id, 400, "This is not a server channel");
    return c;
  };
  route("PATCH", "/channels/:channel", ({ user, p, body }) => {
    const c = serverChannel(user, p.channel, P.MANAGE_CHANNELS);
    need(!c.thread_of || body.parent === void 0 && body.position === void 0, 400, "A thread stays with its channel");
    db.run(
      "update channels set name=?,topic=?,parent_id=?,position=? where id=?",
      body.name === void 0 ? c.name : channelName(body.name, c.kind),
      body.topic === void 0 ? c.topic : text(body.topic, "Topic", { min: 0, max: 300 }),
      body.parent === void 0 ? c.parent_id : parentIn(body.parent, c.server_id, c.kind),
      body.position === void 0 ? c.position : int(body.position, "Position", { max: 1e4 }),
      c.id
    );
    if (body.slow !== void 0) {
      need(c.kind === "text" && !c.thread_of, 400, "Slow mode is for text channels");
      db.run("update channels set slow=? where id=?", int(Number(body.slow), "Slow mode", { max: 21600 }), c.id);
    }
    joined(c.server_id);
    return { body: {} };
  });
  route("POST", "/servers/:server/read", ({ user, p }) => {
    perms.needServer(user, p.server, 0);
    db.run("insert into reads select ?1,id,last_message from channels c where server_id=?2 and (thread_of is null or exists(select 1 from reads r where r.user_id=?1 and r.channel_id=c.id)) on conflict do update set message_id=max(message_id,excluded.message_id)", user, p.server);
    ctx.gateway.resync([user]);
    return { body: {} };
  });
  route("DELETE", "/channels/:channel", ({ user, p }) => {
    const c = serverChannel(user, p.channel, P.MANAGE_CHANNELS);
    const threads2 = db.all("select id from channels where parent_id=? and thread_of is not null", c.id).map((t) => t.id);
    for (const id of [...threads2, c.id]) for (const f of ctx.onChannelDelete) f(id);
    db.tx(() => {
      for (const id of [...threads2, c.id]) db.run("delete from channels where id=?", id);
    });
    perms.clear();
    joined(c.server_id);
    return { body: {} };
  });
  ctx.onChannelDelete = [];
  route("GET", "/channels/:channel/messages", ({ user, p, query }) => {
    perms.needChannel(user, p.channel);
    const limit = int(Number(query.get("limit") ?? 50), "Limit", { min: 1, max: 100 });
    const at = (n) => query.has(n) ? int(Number(query.get(n)), n) : void 0;
    const before = at("before"), after = at("after"), around = at("around");
    const older = (b, n) => db.all("select * from messages where channel_id=? and id<? order by id desc limit ?", p.channel, b, n).reverse();
    const newer = (a, n) => db.all("select * from messages where channel_id=? and id>? order by id limit ?", p.channel, a, n);
    const rows = around !== void 0 ? [...older(around + 1, Math.ceil(limit / 2)), ...newer(around, Math.floor(limit / 2))] : after !== void 0 ? newer(after, limit) : older(before ?? Number.MAX_SAFE_INTEGER, limit);
    const messages = hydrate(rows, user);
    return { body: { messages, users: authors(messages) } };
  });
  route("POST", "/channels/:channel/messages", ({ user, p, body }) => {
    limits.take("message:" + user, 10, 8);
    return { status: 201, body: { message: post(user, p.channel, body) } };
  });
  route("PATCH", "/messages/:message", ({ user, p, body }) => {
    limits.take("edit:" + user, 20, 20);
    const m = visibleMessage(user, p.message, P.SEND);
    need(m.author_id === user, 403, "You can only edit your own messages");
    need(!db.get("select 1 from polls where message_id=?", m.id), 400, "A poll cannot be edited, because people may have voted");
    need(!db.get("select 1 from forwards where message_id=?", m.id), 400, "A forwarded message cannot be edited");
    const secret = isPrivate(db.get("select kind from channels where id=?", m.channel_id).kind);
    db.run("update messages set content=?,sealed=?,edited=? where id=?", secret ? sealed(body.sealed) : text(body.content, "Message", { max: 4e3 }), +secret, Date.now(), m.id);
    const now = message(m.id);
    ctx.gateway.toChannel(m.channel_id, "edit", { id: m.id, channel: m.channel_id, ...shown(now), edited: now.edited });
    return { body: {} };
  });
  route("DELETE", "/messages/:message", ({ user, p }) => {
    const m = visibleMessage(user, p.message);
    need(m.author_id === user || perms.channel(user, m.channel_id) & P.MANAGE_MESSAGES, 403, "You do not have permission to do that");
    for (const f of ctx.onMessageDelete) f(m.id, m.channel_id);
    db.run("delete from messages where id=?", m.id);
    ctx.gateway.toChannel(m.channel_id, "delete", { id: m.id, channel: m.channel_id });
    return { body: {} };
  });
  ctx.onMessageDelete = [];
  route("PUT", "/messages/:message/pin", ({ user, p, body }) => {
    const m = visibleMessage(user, p.message), dm = !db.get("select server_id from channels where id=?", m.channel_id).server_id;
    need(perms.channel(user, m.channel_id) & (dm ? P.SEND : P.MANAGE_MESSAGES), 403, "You do not have permission to do that");
    const pinned = body.pinned !== false;
    if (pinned) need(db.get("select count(*) n from messages where channel_id=? and pinned=1", m.channel_id).n < 50, 400, "A channel can have at most 50 pins");
    db.run("update messages set pinned=? where id=?", +pinned, m.id);
    ctx.gateway.toChannel(m.channel_id, "pin", { id: m.id, channel: m.channel_id, pinned });
    return { body: {} };
  });
  route("GET", "/channels/:channel/pins", ({ user, p }) => {
    perms.needChannel(user, p.channel);
    const messages = hydrate(db.all("select * from messages where channel_id=? and pinned=1 order by id desc", p.channel), user);
    return { body: { messages, users: authors(messages) } };
  });
  const react = (on) => ({ user, p }) => {
    limits.take("react:" + user, 20, 10);
    const m = visibleMessage(user, p.message, P.SEND), emoji = p.emoji;
    need(emoji.length <= 32 && new RegExp("^\\p{RGI_Emoji}$", "v").test(emoji), 400, "That is not an emoji");
    if (on) {
      const known = db.all("select distinct emoji from reactions where message_id=?", m.id).map((r) => r.emoji);
      need(known.includes(emoji) || known.length < 20, 400, "A message can have at most 20 different reactions");
      db.run("insert or ignore into reactions values(?,?,?,?)", m.id, emoji, user, Date.now());
    } else db.run("delete from reactions where message_id=? and emoji=? and user_id=?", m.id, emoji, user);
    const count = db.get("select count(*) n from reactions where message_id=? and emoji=?", m.id, emoji).n;
    ctx.gateway.toChannel(m.channel_id, "reaction", { id: m.id, channel: m.channel_id, emoji, user, on, count });
    return { body: {} };
  };
  route("PUT", "/messages/:message/reactions/:emoji", react(true));
  route("DELETE", "/messages/:message/reactions/:emoji", react(false));
  route("POST", "/channels/:channel/typing", ({ user, p }) => {
    limits.take("typing:" + user, 5, 10);
    perms.needChannel(user, p.channel, P.VIEW | P.SEND);
    ctx.gateway.toUsers(ctx.gateway.audience(p.channel).filter((u) => u !== user), "typing", { channel: p.channel, user });
    return { body: {} };
  });
  route("PUT", "/channels/:channel/read", ({ user, p, body }) => {
    perms.needChannel(user, p.channel);
    const id = Math.min(int(body.message, "Message"), db.get("select last_message from channels where id=?", p.channel).last_message);
    db.run("insert into reads values(?,?,?) on conflict do update set message_id=max(message_id,excluded.message_id)", user, p.channel, id);
    ctx.gateway.toUsers([user], "read", { channel: p.channel, message: id });
    return { body: {} };
  });
  route("POST", "/servers/:server/invites", ({ user, p, body }) => {
    perms.needServer(user, p.server, P.INVITE);
    limits.take("invite:" + user, 20, 3600);
    const code = (0, import_node_crypto2.randomBytes)(9).toString("base64url"), hours = int(body.hours ?? 168, "Expiry", { max: 8760 }), uses = int(body.uses ?? 0, "Uses", { max: 1e3 });
    let channel = null;
    if (body.channel !== void 0) {
      channel = int(body.channel, "Channel");
      perms.needChannel(user, channel);
      need(db.get("select 1 from channels where id=? and server_id=?", channel, p.server), 404, "Channel not found");
      need(perms.newcomer(channel), 400, "New people cannot see this channel. Invite them to the server and give them a role that can");
    }
    db.run("delete from invites where expires<?", Date.now());
    db.run("insert into invites(code,server_id,creator_id,expires,max_uses,channel_id) values(?,?,?,?,?,?)", code, p.server, user, hours ? Date.now() + hours * 36e5 : null, uses || null, channel);
    return { status: 201, body: { code } };
  });
  route("GET", "/invites/:code", ({ p, ip }) => {
    limits.take("peek:" + ip, 30, 60);
    const i = invite(p.code);
    const s = db.get("select s.id,s.name,(select count(*) from members where server_id=s.id) members,u.display inviter from servers s,users u where s.id=? and u.id=?", i.server_id, i.creator_id);
    return { body: i.channel_id && perms.newcomer(i.channel_id) ? { ...s, channel: db.get("select name,kind from channels where id=?", i.channel_id) } : s };
  }, true);
  route("POST", "/invites/:code", ({ user, p }) => {
    limits.take("join:" + user, 20, 600);
    const i = invite(p.code);
    if (db.tx(() => join5(user, i))) joined(i.server_id);
    return { body: { server: i.server_id, channel: i.channel_id && perms.channel(user, i.channel_id) & P.VIEW ? i.channel_id : void 0 } };
  });
  Object.assign(ctx, { snapshot, hydrate, authors, getUser, visibleMessage, message, post, limits, auth: auth2, config, serverChannel, joined });
  ctx.handle = async (method, path, req) => {
    let known = false;
    for (const r of routes) {
      const m = r.match.exec(path);
      if (!m) continue;
      known = true;
      if (r.method !== method) continue;
      need(r.open || req.user, 401, "Sign in to continue");
      const p = {};
      for (const [k, v] of Object.entries(m.groups ?? {})) {
        let s;
        try {
          s = decodeURIComponent(v);
        } catch {
          throw new Fail(400, "Bad address");
        }
        p[k] = ["server", "channel", "message", "role", "user", "file"].includes(k) ? int(/^\d+$/.test(s) ? Number(s) : NaN, "Address") : s;
      }
      return r.fn({ ...req, p });
    }
    throw new Fail(known ? 405 : 404, known ? "Method not allowed" : "Not found");
  };
  return ctx;
}

// chat/server/voice.js
var import_node_crypto3 = require("node:crypto");
function voice(ctx, { ice = [], turn, limit = 10 } = {}) {
  const { db, perms } = ctx, rooms = /* @__PURE__ */ new Map(), parties = /* @__PURE__ */ new Map();
  const toRoom = (channel, type, data) => {
    for (const v of rooms.get(channel)?.values() ?? []) tell(v.conn, type, data);
  };
  const view = (channel) => [...rooms.get(channel)?.values() ?? []].map(({ peer, user, muted, deaf, screen, camera }) => ({ peer, user, muted, deaf, screen, camera }));
  const tell = (c, type, data) => {
    if (c.readyState === 1) c.send(JSON.stringify({ type, data }));
  };
  const announce = (channel) => ctx.gateway.toChannel(channel, "voice", { channel, members: view(channel) });
  function leave(c, reason) {
    const v = c.voice;
    if (!v) return;
    c.voice = null;
    const room = rooms.get(v.channel);
    room?.delete(v.peer);
    if (room && !room.size) {
      rooms.delete(v.channel);
      parties.delete(v.channel);
    }
    if (reason) tell(c, "voice:left", { reason });
    announce(v.channel);
  }
  function servers() {
    if (!turn?.urls?.length) return ice;
    const username2 = Math.floor(Date.now() / 1e3) + 43200 + ":" + (0, import_node_crypto3.randomBytes)(6).toString("hex");
    return [...ice, { urls: turn.urls, username: username2, credential: (0, import_node_crypto3.createHmac)("sha1", turn.secret).update(username2).digest("base64") }];
  }
  const flags = (v, d, bits) => {
    for (const k of ["muted", "deaf"]) if (typeof d[k] === "boolean") v[k] = d[k];
    for (const k of ["screen", "camera"]) if (typeof d[k] === "boolean") v[k] = d[k] && !!(bits & P.STREAM);
  };
  const actions = {
    "voice:join"(c, d) {
      const channel = d.channel, bits = Number.isSafeInteger(channel) ? perms.channel(c.user, channel) : 0;
      const kind = bits && db.get("select kind from channels where id=?", channel).kind;
      if (!(bits & P.CONNECT) || !["voice", "dm", "group"].includes(kind)) return tell(c, "voice:left", { reason: "You cannot join this voice channel" });
      leave(c);
      for (const other of ctx.gateway.connections(c.user)) leave(other, "You joined voice somewhere else");
      if (!rooms.has(channel)) rooms.set(channel, /* @__PURE__ */ new Map());
      const room = rooms.get(channel);
      if (room.size >= limit) {
        return tell(c, "voice:left", { reason: `This voice channel is full (${limit} people)` });
      }
      const v = { peer: (0, import_node_crypto3.randomBytes)(9).toString("base64url"), user: c.user, channel, conn: c, muted: false, deaf: false, screen: false, camera: false };
      flags(v, d, bits);
      const others = view(channel);
      room.set(v.peer, v);
      c.voice = v;
      if (!others.length && kind !== "voice") ctx.onRing?.(channel, c.user);
      tell(c, "voice:ready", { channel, peer: v.peer, peers: others, ice: servers(), party: parties.get(channel) ?? null, now: Date.now() });
      announce(channel);
    },
    "voice:leave"(c) {
      leave(c);
    },
    // Watch together: the server keeps one shared position. Nobody's video passes through it.
    "party:ping"(c, d) {
      if (Number.isFinite(d.t)) tell(c, "party:pong", { t: d.t, now: Date.now() });
    },
    "party:start"(c, d) {
      if (!c.voice || !(perms.channel(c.user, c.voice.channel) & P.STREAM)) return;
      if (typeof d.name !== "string" || !Number.isFinite(d.duration) || d.duration <= 0 || d.duration > 172800 || !Number.isSafeInteger(d.size) || d.size < 0) return;
      const p = { id: (0, import_node_crypto3.randomBytes)(6).toString("base64url"), name: d.name.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").slice(0, 160) || "Video", size: d.size, duration: d.duration, owner: c.user, by: c.user, position: 0, playing: false, at: Date.now() };
      parties.set(c.voice.channel, p);
      toRoom(c.voice.channel, "party", { party: p, now: Date.now() });
    },
    // What the film is, by content. Only the person who brought it can say so, and only once.
    "party:print"(c, d) {
      const p = c.voice && parties.get(c.voice.channel);
      if (!p || d.id !== p.id || c.user !== p.owner || p.print || typeof d.print !== "string" || !/^[0-9a-f]{64}-\d{1,16}$/.test(d.print) || !d.print.endsWith("-" + p.size)) return;
      p.print = d.print;
      toRoom(c.voice.channel, "party", { party: p, now: Date.now() });
    },
    "party:move"(c, d) {
      const p = c.voice && parties.get(c.voice.channel);
      if (!p || d.id !== p.id || !Number.isFinite(d.position) || typeof d.playing !== "boolean") return;
      Object.assign(p, { position: Math.min(p.duration, Math.max(0, d.position)), playing: d.playing, at: Date.now(), by: c.user });
      toRoom(c.voice.channel, "party", { party: p, now: Date.now() });
    },
    "party:stop"(c) {
      if (c.voice && parties.delete(c.voice.channel)) toRoom(c.voice.channel, "party", { party: null, now: Date.now() });
    },
    // Only the name of a sound travels. Each person plays their own copy.
    "sound:play"(c, d) {
      if (!c.voice || !Number.isSafeInteger(d.sound) || !(perms.channel(c.user, c.voice.channel) & P.CONNECT) || Date.now() - (c.sounded ?? 0) < 1e3) return;
      const x = db.get("select s.name,s.file_id file from sounds s join channels c on c.server_id=s.server_id where s.id=? and c.id=?", d.sound, c.voice.channel);
      if (!x) return;
      c.sounded = Date.now();
      toRoom(c.voice.channel, "sound", { ...x, user: c.user });
    },
    "voice:state"(c, d) {
      if (!c.voice) return;
      flags(c.voice, d, perms.channel(c.user, c.voice.channel));
      announce(c.voice.channel);
    },
    "voice:signal"(c, d) {
      const to = c.voice && rooms.get(c.voice.channel)?.get(d.to);
      if (to && to !== c.voice && d.data && typeof d.data === "object") tell(to.conn, "voice:signal", { from: c.voice.peer, data: d.data });
    }
  };
  function sweep() {
    for (const [channel, room] of [...rooms]) for (const v of [...room.values()]) {
      const bits = perms.channel(v.user, channel);
      if (!(bits & P.CONNECT)) leave(v.conn, "You no longer have access to this voice channel");
      else if (!(bits & P.STREAM) && (v.screen || v.camera)) {
        v.screen = v.camera = false;
        announce(channel);
      }
    }
  }
  ctx.extend.push((_, out) => ({ voice: Object.fromEntries(out.channels.filter((c) => rooms.has(c.id)).map((c) => [c.id, view(c.id)])) }));
  return { onMessage: (c, m) => {
    if (m && Object.hasOwn(actions, m.type) && m.data && typeof m.data === "object") actions[m.type](c, m.data);
  }, onOffline: (c) => leave(c), sweep, rooms };
}

// chat/server/files.js
var import_node_fs = require("node:fs");
var import_promises = require("node:fs/promises");
var import_node_events = require("node:events");
var import_node_crypto4 = require("node:crypto");
var import_node_path = require("node:path");
var import_promises2 = require("node:stream/promises");

// chat/server/sniff.js
function sniff(head) {
  const at = (s, i = 0) => head.startsWith(s, i);
  if (at("\x89PNG\r\n\n")) return "image/png";
  if (at("\xFF\xD8\xFF")) return "image/jpeg";
  if (at("GIF87a") || at("GIF89a")) return "image/gif";
  if (at("RIFF") && at("WEBP", 8)) return "image/webp";
  if (at("RIFF") && at("WAVE", 8)) return "audio/wav";
  if (at("ftyp", 4)) return at("M4A", 8) ? "audio/mp4" : "video/mp4";
  if (at("E\xDF\xA3")) return "video/webm";
  if (at("OggS")) return "audio/ogg";
  if (at("ID3") || head.charCodeAt(0) === 255 && (head.charCodeAt(1) & 230) === 226) return "audio/mpeg";
  return "application/octet-stream";
}

// chat/server/files.js
var sniff2 = (b) => sniff(b.toString("latin1", 0, 16));
function files(ctx, { dir, maxFile = 25 * 1024 * 1024, quota = 2 * 1024 * 1024 * 1024, idle = 3e4 }) {
  const { db, perms, limits } = ctx, path = (id) => (0, import_node_path.join)(dir, id), busy = /* @__PURE__ */ new Map();
  (0, import_node_fs.mkdirSync)(dir, { recursive: true, mode: 448 });
  for (const f of (0, import_node_fs.readdirSync)(dir)) if (f.endsWith(".part")) (0, import_node_fs.unlinkSync)((0, import_node_path.join)(dir, f));
  const erase = (ids) => {
    for (const { id } of ids) (0, import_promises.unlink)(path(id)).catch(() => {
    });
  };
  ctx.eraseFiles = erase;
  const stored = (user) => db.get("select coalesce(sum(size),0) n from files where user_id=?", user).n;
  const room = (user, size) => need(stored(user) + size <= quota, 413, "You have used all of your upload space");
  async function receive(req, user, max) {
    const claimed = Number(req.headers["content-length"]);
    need(claimed > 0, 411, "The file is empty");
    need(claimed <= max, 413, `Files can be at most ${Math.round(max / 1048576)} MB`);
    need((busy.get(user) ?? 0) < 4, 429, "Wait for your other uploads to finish");
    room(user, claimed);
    busy.set(user, (busy.get(user) ?? 0) + 1);
    let moved = true;
    req.upload = true;
    const watch = setInterval(() => {
      if (!moved) req.destroy();
      moved = false;
    }, idle);
    const id = (0, import_node_crypto4.randomBytes)(18).toString("base64url"), part2 = path(id + ".part");
    let size = 0, head = Buffer.alloc(0);
    try {
      await (0, import_promises2.pipeline)(req, async function* (source) {
        for await (const c of source) {
          moved = true;
          size += c.length;
          need(size <= max, 413, "That file is too large");
          if (head.length < 16) head = Buffer.concat([head, c.subarray(0, 16)]);
          yield c;
        }
      }, (0, import_node_fs.createWriteStream)(part2, { mode: 384 }));
      need(size === claimed, 400, "The upload was interrupted");
      await (0, import_promises.rename)(part2, path(id));
      room(user, size);
      return { id, size, type: sniff2(head) };
    } catch (e) {
      await (0, import_promises.unlink)(part2).catch(() => {
      });
      await (0, import_promises.unlink)(path(id)).catch(() => {
      });
      throw e.code === "ERR_STREAM_PREMATURE_CLOSE" || e.code === "ECONNRESET" ? Object.assign(e, { quiet: true }) : e;
    } finally {
      clearInterval(watch);
      const n = busy.get(user) - 1;
      n ? busy.set(user, n) : busy.delete(user);
    }
  }
  const hush = (channel, f) => isPrivate(db.get("select kind from channels where id=?", channel)?.kind) ? { ...f, name: "file", type: "application/octet-stream", w: null, h: null } : f;
  const save = (f, user, kind, name, channel, w, h) => db.run("insert into files(id,user_id,kind,channel_id,name,type,size,width,height,created) values(?,?,?,?,?,?,?,?,?,?)", f.id, user, kind, channel, name, f.type, f.size, w, h, Date.now());
  const side = (v) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 && n <= 2e4 ? n : null;
  };
  const clean = (v) => {
    let n = "file";
    try {
      n = decodeURIComponent(v ?? "file");
    } catch {
    }
    return n.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/g, "").trim().slice(-120) || "file";
  };
  const parts = /* @__PURE__ */ new Map(), forget = (id, u) => {
    parts.delete(id);
    u.req?.destroy();
    if (!u.file) (0, import_promises.unlink)(path(id + ".part")).catch(() => {
    });
  };
  const part = (user, id) => {
    const u = parts.get(id);
    need(u?.user === user, 404, "That upload has expired. Add the file again.");
    u.at = Date.now();
    return u;
  };
  ctx.route("POST", "/channels/:channel/uploads", ({ user, p, body }) => {
    limits.take("upload:" + user, 30, 60);
    perms.needChannel(user, p.channel, P.VIEW | P.SEND | P.ATTACH);
    const size = int(body.size, "Size"), mine = [...parts.values()].filter((u) => u.user === user && !u.file);
    need(size > 0, 400, "The file is empty");
    need(size <= maxFile, 413, `Files can be at most ${Math.round(maxFile / 1048576)} MB`);
    need(mine.length < 20, 429, "Wait for your other uploads to finish");
    need(db.get("select coalesce(sum(size),0) n from files where user_id=?", user).n + mine.reduce((n, u) => n + u.size, 0) + size <= quota, 413, "You have used all of your upload space");
    const id = (0, import_node_crypto4.randomBytes)(18).toString("base64url");
    parts.set(id, { user, channel: Number(p.channel), size, have: 0, name: clean(encodeURIComponent(String(body.name ?? "file").slice(0, 300).toWellFormed())), w: side(body.width), h: side(body.height), at: Date.now() });
    return { status: 201, body: { id } };
  });
  ctx.route("GET", "/uploads/:upload", ({ user, p }) => {
    const u = part(user, p.upload);
    return { body: { have: u.have, file: u.file } };
  });
  ctx.route("DELETE", "/uploads/:upload", ({ user, p }) => {
    const u = part(user, p.upload);
    if (!u.file) forget(p.upload, u);
    return { body: {} };
  });
  async function resume(req, user, id, from) {
    const u = part(user, id);
    while (u.req) {
      u.req.destroy();
      await u.done;
    }
    if (u.file) return u;
    need(parts.get(id) === u, 404, "That upload has expired. Add the file again.");
    need(from === u.have, 409, "Ask where to continue");
    const claimed = Number(req.headers["content-length"]);
    need(claimed > 0 && u.have + claimed <= u.size, 400, "That is more than the file holds");
    let moved = true, free;
    u.req = req;
    u.done = new Promise((r) => free = r);
    req.upload = true;
    const watch = setInterval(() => {
      if (!moved) req.destroy();
      moved = false;
    }, idle), to = (0, import_node_fs.createWriteStream)(path(id + ".part"), { flags: u.have ? "r+" : "w", start: u.have, mode: 384 });
    try {
      try {
        await (0, import_promises2.pipeline)(req, async function* (source) {
          for await (const c of source) {
            moved = true;
            u.at = Date.now();
            yield c;
          }
        }, to);
      } finally {
        if (!to.closed) await (0, import_node_events.once)(to, "close").catch(() => {
        });
        try {
          u.have = (0, import_node_fs.statSync)(path(id + ".part")).size;
        } catch {
          u.have = 0;
        }
      }
      if (u.have === u.size && parts.get(id) === u) {
        perms.needChannel(user, u.channel, P.VIEW | P.SEND | P.ATTACH);
        const f = await (0, import_promises.open)(path(id + ".part")), head = Buffer.alloc(16);
        let type;
        try {
          type = sniff2(head.subarray(0, (await f.read(head, 0, 16, 0)).bytesRead));
        } finally {
          await f.close();
        }
        await (0, import_promises.rename)(path(id + ".part"), path(id));
        try {
          room(user, u.size);
        } catch (e) {
          parts.delete(id);
          erase([{ id }]);
          throw e;
        }
        const kept = hush(u.channel, { name: u.name, type, w: u.w, h: u.h });
        save({ id, size: u.size, type: kept.type }, user, "attachment", kept.name, u.channel, kept.w, kept.h);
        u.file = { id, name: kept.name, type: kept.type, size: u.size, width: kept.w, height: kept.h };
      }
      return u;
    } finally {
      clearInterval(watch);
      u.req = null;
      free();
    }
  }
  const reply2 = (res, status, body) => res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(body));
  async function picture(req, user) {
    const f = await receive(req, user, 1024 * 1024);
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(f.type)) {
      erase([f]);
      need(false, 400, "Choose a PNG, JPEG, WebP or GIF picture");
    }
    return f;
  }
  ctx.raw.push(async (req, res, url, info) => {
    const p = url.pathname;
    let m;
    if (req.method === "POST" && (m = /^\/api\/channels\/(\d{1,16})\/files$/.exec(p))) {
      need(info.user, 401, "Sign in to continue");
      limits.take("upload:" + info.user, 30, 60);
      const channel = +m[1];
      perms.needChannel(info.user, channel, P.VIEW | P.SEND | P.ATTACH);
      const got = await receive(req, info.user, maxFile), f = hush(channel, { ...got, name: clean(req.headers["x-file-name"]), w: side(req.headers["x-width"]), h: side(req.headers["x-height"]) });
      save(f, info.user, "attachment", f.name, channel, f.w, f.h);
      reply2(res, 201, { file: { id: f.id, name: f.name, type: f.type, size: f.size, width: f.w, height: f.h } });
      return true;
    }
    if (req.method === "PUT" && (m = /^\/api\/uploads\/([\w-]{24})$/.exec(p))) {
      need(info.user, 401, "Sign in to continue");
      limits.take("part:" + info.user, 120, 60);
      const u = await resume(req, info.user, m[1], Number(url.searchParams.get("from")));
      reply2(res, 200, { have: u.have, file: u.file });
      return true;
    }
    if (req.method === "PUT" && p === "/api/me/avatar") {
      need(info.user, 401, "Sign in to continue");
      limits.take("avatar:" + info.user, 10, 600);
      const f = await picture(req, info.user), old = db.all("select id from files where user_id=? and kind='avatar'", info.user);
      db.tx(() => {
        db.run("delete from files where user_id=? and kind='avatar'", info.user);
        save(f, info.user, "avatar", "avatar", null, null, null);
        db.run("update users set avatar=? where id=?", f.id, info.user);
      });
      erase(old);
      const now = ctx.getUser(info.user);
      ctx.gateway.toUsers([info.user, ...ctx.gateway.peersOf(info.user)], "user", now);
      reply2(res, 200, { user: now });
      return true;
    }
    if (req.method === "PUT" && (m = /^\/api\/servers\/(\d{1,16})\/icon$/.exec(p))) {
      need(info.user, 401, "Sign in to continue");
      const sid = +m[1];
      perms.needServer(info.user, sid, P.MANAGE_SERVER);
      limits.take("avatar:" + info.user, 10, 600);
      const f = await picture(req, info.user), old = db.get("select icon id from servers where id=?", sid);
      db.tx(() => {
        if (old?.id) db.run("delete from files where id=?", old.id);
        save(f, info.user, "icon", "icon", null, null, null);
        db.run("update servers set icon=? where id=?", f.id, sid);
      });
      if (old?.id) erase([old]);
      ctx.joined(sid);
      reply2(res, 200, {});
      return true;
    }
    if (req.method === "POST" && (m = /^\/api\/servers\/(\d{1,16})\/emojis$/.exec(p))) {
      need(info.user, 401, "Sign in to continue");
      const sid = +m[1], name = String(req.headers["x-name"] ?? "").toLowerCase();
      perms.needServer(info.user, sid, P.MANAGE_SERVER);
      limits.take("emoji:" + info.user, 30, 600);
      need(/^[a-z0-9_]{2,32}$/.test(name), 400, "Names use 2 to 32 letters, numbers or underscores");
      const free = () => {
        need(db.get("select count(*) n from emojis where server_id=?", sid).n < 100, 400, "A server can have at most 100 emoji");
        need(!db.get("select 1 from emojis where server_id=? and name=?", sid, name), 409, "That name is taken");
      };
      free();
      const f = await picture(req, info.user);
      try {
        db.tx(() => {
          free();
          save(f, info.user, "emoji", name, null, null, null);
          db.run("insert into emojis values(?,?,?,?)", db.id(), sid, name, f.id);
        });
      } catch (e) {
        erase([f]);
        throw e;
      }
      perms.clear();
      ctx.joined(sid);
      reply2(res, 201, {});
      return true;
    }
    if (req.method === "POST" && (m = /^\/api\/servers\/(\d{1,16})\/sounds$/.exec(p))) {
      need(info.user, 401, "Sign in to continue");
      const sid = +m[1], name = clean(req.headers["x-file-name"]).slice(0, 32);
      perms.needServer(info.user, sid, P.MANAGE_SERVER);
      limits.take("emoji:" + info.user, 30, 600);
      const free = () => need(db.get("select count(*) n from sounds where server_id=?", sid).n < 48, 400, "A server can have at most 48 sounds");
      free();
      const f = await receive(req, info.user, 1048576);
      try {
        need(/^audio\/|^video\/webm$/.test(f.type), 400, "Choose an MP3, WAV, OGG, M4A or WebM sound");
        db.tx(() => {
          free();
          save(f, info.user, "sound", name, null, null, null);
          db.run("insert into sounds values(?,?,?,?)", db.id(), sid, name, f.id);
        });
      } catch (e) {
        erase([f]);
        throw e;
      }
      perms.clear();
      ctx.joined(sid);
      reply2(res, 201, {});
      return true;
    }
    if (["GET", "HEAD"].includes(req.method) && (m = /^\/api\/files\/([\w-]{24})$/.exec(p))) {
      need(info.user, 401, "Sign in to continue");
      const f = db.get("select * from files where id=?", m[1]);
      need(f && (f.kind !== "attachment" || (f.message_id ? perms.channel(info.user, f.channel_id) & P.VIEW : f.user_id === info.user)), 404, "File not found");
      let size;
      try {
        size = (0, import_node_fs.statSync)(path(f.id)).size;
      } catch {
        need(false, 404, "File not found");
      }
      const inline = f.type !== "application/octet-stream" && !url.searchParams.has("download");
      const h = { "Content-Type": f.type, "Cache-Control": "private, max-age=31536000, immutable", "Accept-Ranges": "bytes", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}` };
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
      let from = 0, to = size - 1, status = 200;
      if (r && (r[1] || r[2])) {
        if (r[1]) {
          from = +r[1];
          if (r[2]) to = Math.min(to, +r[2]);
        } else from = Math.max(0, size - r[2]);
        if (from > to || from >= size) {
          res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
          return true;
        }
        status = 206;
        h["Content-Range"] = `bytes ${from}-${to}/${size}`;
      }
      res.writeHead(status, { ...h, "Content-Length": to - from + 1 });
      if (req.method === "HEAD") res.end();
      else await (0, import_promises2.pipeline)((0, import_node_fs.createReadStream)(path(f.id), { start: from, end: to }), res).catch(() => {
      });
      return true;
    }
  });
  ctx.extend.push((_, out) => {
    for (const s of out.servers) s.emojis = perms.memo("emojis" + s.id, () => db.all("select name,file_id file from emojis where server_id=? order by name", s.id));
    for (const s of out.servers) s.sounds = perms.memo("sounds" + s.id, () => db.all("select id,name,file_id file from sounds where server_id=? order by name,id", s.id));
    return {};
  });
  ctx.beforePost.push((user, channel, body, bits) => {
    if (body.files === void 0) return;
    need(Array.isArray(body.files) && body.files.length <= 10 && body.files.every((f) => typeof f === "string"), 400, "Attach at most 10 files");
    body.files = [...new Set(body.files)];
    if (!body.files.length) return;
    need(bits & P.ATTACH, 403, "You cannot attach files here");
    for (const f of body.files) need(db.get("select 1 from files where id=? and user_id=? and channel_id=? and message_id is null and kind='attachment'", f, user, channel), 400, "An attachment is no longer available. Add it again.");
  });
  ctx.onPost.push((_, __, id, body) => {
    (body.files ?? []).forEach((f, i) => db.run("update files set message_id=?,position=? where id=?", id, i, f));
  });
  ctx.decorate.push((list) => {
    const by = new Map(list.map((m) => [m.id, m]));
    for (const f of db.all("select id,message_id,name,type,size,width,height from files where message_id in(select value from json_each(?)) order by position", JSON.stringify([...by.keys()]))) {
      const { message_id, ...rest } = f;
      (by.get(message_id).files ??= []).push(rest);
    }
  });
  ctx.route("DELETE", "/servers/:server/emojis/:emoji", ({ user, p }) => {
    perms.needServer(user, p.server, P.MANAGE_SERVER);
    const e = db.get("select * from emojis where server_id=? and name=?", p.server, p.emoji);
    need(e, 404, "Emoji not found");
    db.run("delete from emojis where id=?", e.id);
    drop("id=?", e.file_id);
    perms.clear();
    ctx.joined(p.server);
    return { body: {} };
  });
  ctx.route("DELETE", "/servers/:server/sounds/:sound", ({ user, p }) => {
    perms.needServer(user, p.server, P.MANAGE_SERVER);
    const x = db.get("select * from sounds where server_id=? and id=?", p.server, Number(p.sound) || 0);
    need(x, 404, "Sound not found");
    db.run("delete from sounds where id=?", x.id);
    drop("id=?", x.file_id);
    perms.clear();
    ctx.joined(p.server);
    return { body: {} };
  });
  const drop = (where, ...a) => {
    const old = db.all("select id from files where " + where, ...a);
    db.run("delete from files where " + where, ...a);
    erase(old);
  };
  ctx.onMessageDelete.push((id) => drop("message_id=?", id));
  ctx.onChannelDelete.push((id) => drop("channel_id=?", id));
  ctx.onServerDelete.push((id) => {
    drop("channel_id in(select id from channels where server_id=?)", id);
    drop("id=(select icon from servers where id=?)", id);
    drop("id in(select file_id from emojis where server_id=?)", id);
    drop("id in(select file_id from sounds where server_id=?)", id);
  });
  const tidy = () => {
    for (const [id, u] of parts) if (Date.now() - u.at > 36e5) forget(id, u);
    drop("kind='attachment' and message_id is null and created<?", Date.now() - 864e5);
  };
  tidy();
  const timer = setInterval(tidy, 36e5);
  timer.unref();
  return { close: () => clearInterval(timer) };
}

// chat/server/search.js
function search(ctx) {
  const { db, perms, route, limits } = ctx;
  function find(user, channels, query) {
    limits.take("search:" + user, 20, 20);
    let q = text(query.get("q") ?? "", "Search", { min: 0, max: 200 }), from, files2 = false;
    q = q.replace(/(^|\s)from:@?([\w.]+)/gi, (_, a, n) => {
      from = n;
      return a;
    }).replace(/(^|\s)has:file\b/gi, (_, a) => {
      files2 = true;
      return a;
    });
    const words = (q.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 12).map((w) => `"${w}"*`);
    need(words.length || from || files2, 400, "Type something to search for");
    const before = query.has("before") ? int(Number(query.get("before")), "Before") : Number.MAX_SAFE_INTEGER, where = ["m.id<?", "m.channel_id in(select value from json_each(?))"], args = [before, JSON.stringify(channels)];
    if (words.length) {
      where.push("m.id in(select rowid from messages_fts where messages_fts match ?)");
      args.push(words.join(" "));
    }
    if (from) {
      where.push("m.author_id=(select id from users where username=?)");
      args.push(from);
    }
    if (files2) where.push("exists(select 1 from files f where f.message_id=m.id)");
    const rows = db.all(`select m.* from messages m where ${where.join(" and ")} order by m.id desc limit 26`, ...args), messages = ctx.hydrate(rows.slice(0, 25), user);
    return { body: { messages, users: ctx.authors(messages), more: rows.length > 25 } };
  }
  route("GET", "/mentions", ({ user, query }) => {
    limits.take("search:" + user, 20, 20);
    let before = query.has("before") ? int(Number(query.get("before")), "Before") : Number.MAX_SAFE_INTEGER;
    const found = [], seen = /* @__PURE__ */ new Map(), visible = (c) => {
      if (!seen.has(c)) seen.set(c, !!(perms.channel(user, c) & P.VIEW));
      return seen.get(c);
    };
    for (let round = 0; round < 5 && found.length < 26; round++) {
      const rows = db.all("select message_id id,channel_id channel from mentions where user_id=? and message_id<? order by message_id desc limit 200", user, before);
      if (!rows.length) break;
      before = rows.at(-1).id;
      found.push(...rows.filter((r) => visible(r.channel)).map((r) => r.id));
    }
    const messages = ctx.hydrate(db.all("select * from messages where id in(select value from json_each(?)) order by id desc", JSON.stringify(found.slice(0, 25))), user);
    return { body: { messages, users: ctx.authors(messages), more: found.length > 25 } };
  });
  route("GET", "/servers/:server/search", ({ user, p, query }) => {
    perms.needServer(user, p.server, 0);
    return find(user, db.all("select id from channels where server_id=?", p.server).map((c) => c.id).filter((c) => perms.channel(user, c) & P.VIEW), query);
  });
  route("GET", "/channels/:channel/search", ({ user, p, query }) => {
    perms.needChannel(user, p.channel);
    return find(user, [p.channel], query);
  });
}

// chat/server/keep.js
var LIMIT = 500;
function keep(ctx) {
  const { db, perms, route, limits } = ctx;
  ctx.extend.push((user) => ({ saved: db.all("select message_id id from saved where user_id=?", user).map((r) => r.id) }));
  route("PUT", "/messages/:message/unread", ({ user, p }) => {
    limits.take("unread:" + user, 30, 60);
    const m = ctx.visibleMessage(user, p.message), before = m.id - 1;
    db.run("insert into reads values(?,?,?) on conflict do update set message_id=excluded.message_id", user, m.channel_id, before);
    const { n } = db.get("select count(*) n from mentions where user_id=? and channel_id=? and message_id>?", user, m.channel_id, before);
    ctx.gateway.toUsers([user], "unread", { channel: m.channel_id, message: before, mentions: n });
    return { body: {} };
  });
  route("PUT", "/messages/:message/saved", ({ user, p }) => {
    limits.take("save:" + user, 60, 60);
    const m = ctx.visibleMessage(user, p.message);
    need(db.get("select count(*) n from saved where user_id=?", user).n < LIMIT, 400, `You can save at most ${LIMIT} messages`);
    db.run("insert or ignore into saved values(?,?,?)", user, m.id, Date.now());
    ctx.gateway.toUsers([user], "saved", { message: m.id, on: true });
    return { body: {} };
  });
  route("DELETE", "/messages/:message/saved", ({ user, p }) => {
    db.run("delete from saved where user_id=? and message_id=?", user, p.message);
    ctx.gateway.toUsers([user], "saved", { message: p.message, on: false });
    return { body: {} };
  });
  route("GET", "/saved", ({ user, query }) => {
    limits.take("search:" + user, 20, 20);
    const skip = query.has("skip") ? int(Number(query.get("skip")), "Skip", { max: LIMIT }) : 0, seen = /* @__PURE__ */ new Map(), visible = (c) => {
      if (!seen.has(c)) seen.set(c, !!(perms.channel(user, c) & P.VIEW));
      return seen.get(c);
    };
    const all = db.all("select m.* from saved s join messages m on m.id=s.message_id where s.user_id=? order by s.created desc,m.id desc", user).filter((m) => visible(m.channel_id)), messages = ctx.hydrate(all.slice(skip, skip + 25), user);
    return { body: { messages, users: ctx.authors(messages), more: all.length > skip + 25 } };
  });
}

// chat/server/push.js
var import_node_crypto5 = require("node:crypto");
var b64 = (b) => Buffer.from(b).toString("base64url");
var raw = (s) => Buffer.from(s, "base64url");
var SERVICES = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[\w-]+\.notify\.windows\.com$/];
function encrypt(message, { p256dh, auth: auth2 }, { salt = (0, import_node_crypto5.randomBytes)(16), key } = {}) {
  const mine = (0, import_node_crypto5.createECDH)("prime256v1");
  key ? mine.setPrivateKey(key) : mine.generateKeys();
  const theirs = raw(p256dh), shared = mine.computeSecret(theirs), own = mine.getPublicKey();
  const ikm = (0, import_node_crypto5.hkdfSync)("sha256", shared, raw(auth2), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, own]), 32);
  const part = (info, n) => Buffer.from((0, import_node_crypto5.hkdfSync)("sha256", ikm, salt, Buffer.from(`Content-Encoding: ${info}\0`), n));
  const c = (0, import_node_crypto5.createCipheriv)("aes-128-gcm", part("aes128gcm", 16), part("nonce", 12)), head = Buffer.alloc(21);
  salt.copy(head);
  head.writeUInt32BE(4096, 16);
  head[20] = own.length;
  return Buffer.concat([head, own, c.update(message), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}
function push(ctx, { contact, allow, log = console.error } = {}) {
  const { db, route, limits } = ctx;
  if (!contact) {
    ctx.extend.push(() => ({ push: null }));
    return { close() {
    } };
  }
  let pair = db.get("select value from settings where key='push'")?.value;
  if (!pair) {
    const k = (0, import_node_crypto5.createECDH)("prime256v1");
    k.generateKeys();
    pair = JSON.stringify({ open: b64(k.getPublicKey()), secret: b64(k.getPrivateKey()) });
    db.run("insert into settings values('push',?)", pair);
  }
  const { open: open3, secret } = JSON.parse(pair), point = raw(open3), signer = (0, import_node_crypto5.createPrivateKey)({ format: "jwk", key: { kty: "EC", crv: "P-256", d: secret, x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) } });
  ctx.extend.push(() => ({ push: open3 }));
  const trusted = (v) => {
    try {
      const u = new URL(v);
      return allow ? allow(u) : u.protocol === "https:" && !u.port && !u.username && SERVICES.some((s) => s.test(u.hostname));
    } catch {
      return false;
    }
  };
  const tokens = /* @__PURE__ */ new Map();
  function token(origin) {
    const old = tokens.get(origin), now = Math.floor(Date.now() / 1e3);
    if (old && old.until > now + 600) return old.value;
    const until = now + 43200, body = b64(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64(JSON.stringify({ aud: origin, exp: until, sub: contact })), value = body + "." + b64((0, import_node_crypto5.sign)("sha256", Buffer.from(body), { key: signer, dsaEncoding: "ieee-p1363" }));
    tokens.set(origin, { until, value });
    return value;
  }
  const queue = [];
  let active = 0, closed = false, warned = 0;
  async function deliver({ sub, data, ttl }) {
    const r = await fetch(sub.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(1e4), headers: { TTL: String(ttl), Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: `vapid t=${token(new URL(sub.endpoint).origin)}, k=${open3}` }, body: encrypt(data, sub) });
    await r.body?.cancel();
    if (closed) return;
    if (r.status === 404 || r.status === 410) db.run("delete from push where endpoint=?", sub.endpoint);
    else if (!r.ok) throw Error("status " + r.status);
  }
  function pump() {
    while (active < 8 && queue.length && !closed) {
      active++;
      deliver(queue.shift()).catch((e) => {
        if (!closed && Date.now() - warned > 36e5) {
          warned = Date.now();
          log("Push delivery problem: " + e.message);
        }
      }).finally(() => {
        active--;
        pump();
      });
    }
  }
  const looking = (user) => ctx.gateway.connections(user).some((c) => c.focused);
  function send(user, message, ttl = 86400) {
    if (looking(user) || db.get("select status from users where id=?", user).status === "dnd") return;
    const data = Buffer.from(JSON.stringify(message));
    for (const sub of db.all("select endpoint,p256dh,auth from push where user_id=?", user)) if (queue.length < 5e3) queue.push({ sub, data, ttl });
    pump();
  }
  ctx.pushTo = send;
  const { names, clip } = ctx.words;
  const wanting = (channel) => {
    const c = db.get("select id,server_id,parent_id,thread_of,name from channels where id=?", channel);
    return { c, people: db.all(`select distinct user_id id from push where user_id in(select user_id from ${c.server_id ? "members where server_id" : "recipients where channel_id"}=?)`, c.server_id ?? c.id).map((r) => r.id).filter((u) => ctx.perms.channel(u, channel) & 1) };
  };
  const ignores = (user, other) => db.get("select 1 from relations where user_id=? and other_id=? and kind='block'", user, other);
  ctx.afterPost.push((m, targets) => {
    const { c, people } = wanting(m.channel);
    for (const u of people) {
      if (u === m.author || ignores(u, m.author)) continue;
      const level = ctx.levelOf(u, c);
      if (level === "none" || level === "mentions" && !targets.includes(u)) continue;
      send(u, { title: c.server_id ? `${names(m.author, c.server_id)} in #${c.name}` : names(m.author), body: clip(m), channel: c.id });
    }
  });
  ctx.onRing = (channel, from) => {
    const { c, people } = wanting(channel);
    for (const u of people) if (u !== from && !ignores(u, from) && ctx.levelOf(u, c) !== "none") send(u, { title: names(from), body: "Incoming call", channel }, 30);
  };
  route("POST", "/push", ({ user, session, body }) => {
    limits.take("push:" + user, 20, 600);
    const endpoint = text(body.endpoint, "Address", { max: 1e3 }), { p256dh, auth: auth2 } = body.keys ?? {};
    need(trusted(endpoint), 400, "This browser uses a push service that is not supported");
    need(typeof p256dh === "string" && raw(p256dh).length === 65 && raw(p256dh)[0] === 4 && typeof auth2 === "string" && raw(auth2).length === 16, 400, "The browser sent an invalid key");
    try {
      encrypt("", { p256dh, auth: auth2 });
    } catch {
      need(false, 400, "The browser sent an invalid key");
    }
    db.run("insert into push values(?,?,?,?,?,?) on conflict do update set user_id=excluded.user_id,session=excluded.session,p256dh=excluded.p256dh,auth=excluded.auth,created=excluded.created", endpoint, user, session, p256dh, auth2, Date.now());
    db.run("delete from push where user_id=?1 and endpoint not in(select endpoint from push where user_id=?1 order by created desc limit 10)", user);
    return { status: 201, body: {} };
  });
  route("POST", "/push/remove", ({ user, body }) => {
    db.run("delete from push where endpoint=? and user_id=?", text(body.endpoint, "Address", { max: 1e3 }), user);
    return { body: {} };
  });
  return { close() {
    closed = true;
    queue.length = 0;
  } };
}

// chat/server/notify.js
function notify(ctx) {
  const { db, perms, route, limits } = ctx;
  const read = (user) => Object.fromEntries(db.all("select scope,level,until from notify where user_id=? and (until is null or until>?)", user, Date.now()).map((r) => [r.scope, { level: r.level, until: r.until }]));
  ctx.levelOf = (user, c) => {
    const n = read(user), at = (id) => id && n[id]?.level;
    return at(c.id) || c.thread_of && at(c.parent_id) || at(c.server_id) || (c.server_id ? n[0]?.level ?? "mentions" : "all");
  };
  ctx.extend.push((user) => ({ notify: read(user) }));
  route("PUT", "/notify/:scope", ({ user, p, body }) => {
    const scope = Number(p.scope);
    need(Number.isSafeInteger(scope) && scope >= 0, 404, "Not found");
    if (scope) {
      if (db.get("select 1 from servers where id=?", scope)) perms.needServer(user, scope, 0);
      else perms.needChannel(user, scope, P.VIEW);
    }
    need(["default", "all", "mentions", "none"].includes(body.level), 400, "Choose what to be notified about");
    const minutes = body.minutes ?? null;
    need(minutes === null || body.level === "none" && Number.isInteger(minutes) && minutes > 0 && minutes <= 43200, 400, "Choose how long to mute");
    if (body.level === "default") db.run("delete from notify where user_id=? and scope=?", user, scope);
    else db.run("insert into notify values(?,?,?,?) on conflict do update set level=excluded.level,until=excluded.until", user, scope, body.level, minutes && Date.now() + minutes * 6e4);
    const all = read(user);
    ctx.gateway.toUsers([user], "notify", all);
    return { body: {} };
  });
  const names = (id, server) => server && db.get("select nick from members where server_id=? and user_id=?", server, id)?.nick || ctx.getUser(id).display, clip = (m) => m.sealed ? "New message" : [...m.content.replace(/\|\|[^]*?\|\|/g, "[spoiler]")].slice(0, 180).join("") || "Sent a file";
  ctx.words = { names, clip };
  route("GET", "/waiting", ({ user, query }) => {
    limits.take("waiting:" + user, 20, 60);
    const at = db.id(), items = [];
    if (!query.has("after") || db.get("select status from users where id=?", user).status === "dnd") return { body: { at, items } };
    const after = int(Number(query.get("after")), "After"), open3 = db.all(`select c.id,c.server_id,c.parent_id,c.thread_of,c.name,r.message_id seen from channels c left join reads r on r.channel_id=c.id and r.user_id=?1
   where c.last_message>max(coalesce(r.message_id,0),?2) and (c.server_id in(select server_id from members where user_id=?1) or c.id in(select channel_id from recipients where user_id=?1)) order by c.last_message desc limit 200`, user, after);
    for (const c of open3) {
      if (items.length === 10) break;
      const level = ctx.levelOf(user, c);
      if (level === "none" || !(perms.channel(user, c.id) & 1)) continue;
      const pinged = level === "mentions" || c.thread_of && !c.seen, list = db.all(`select m.author_id author,m.content,m.sealed from messages m where m.channel_id=?1 and m.id>?2 and m.author_id<>?3 and m.author_id not in(select other_id from relations where user_id=?3 and kind='block')
    ${pinged ? "and exists(select 1 from mentions x where x.message_id=m.id and x.user_id=?3)" : ""} order by m.id desc limit 21`, c.id, Math.max(after, c.seen ?? 0), user);
      if (!list.length) continue;
      const [m] = list, more = list.length - 1;
      items.push({ channel: c.id, title: c.server_id ? `${names(m.author, c.server_id)} in #${c.name}` : names(m.author), body: clip(m) + (more ? ` (and ${more > 19 ? "more than 19" : more} more)` : "") });
    }
    return { body: { at, items } };
  });
  ctx.onChannelDelete.push((id) => db.run("delete from notify where scope=?", id));
  ctx.onServerDelete.push((id) => db.run("delete from notify where scope=? or scope in(select id from channels where server_id=?)", id, id));
  ctx.onLeave.push((user, server) => {
    if (server) db.run("delete from notify where user_id=? and (scope=? or scope in(select id from channels where server_id=?))", user, server, server);
  });
}

// chat/server/webhooks.js
var import_node_crypto6 = require("node:crypto");
var digest2 = (t) => (0, import_node_crypto6.createHash)("sha256").update(t).digest("base64url");
var line = (s, n = 200) => [...String(s ?? "").replace(/\s+/g, " ").trim()].slice(0, n).join("");
function github(event, d) {
  const repo = line(d.repository?.full_name, 120), who = line(d.sender?.login, 60), url = (v) => /^https:\/\/[^\s]{1,500}$/.test(v) ? v : "";
  if (event === "ping") return `GitHub is connected to ${repo || "this channel"}`;
  if (event === "push") {
    const list = Array.isArray(d.commits) ? d.commits : [], branch = line(String(d.ref ?? "").replace(/^refs\/(heads|tags)\//, ""), 100);
    if (!list.length) return;
    return [`**${who}** pushed ${list.length} ${list.length === 1 ? "commit" : "commits"} to ${branch} in ${repo}`, ...list.slice(0, 5).map((c) => "> " + line(String(c?.message ?? "").split("\n")[0], 120)), ...list.length > 5 ? [`> and ${list.length - 5} more`] : [], url(d.compare)].filter(Boolean).join("\n");
  }
  const item = (kind, x, done) => [`**${who}** ${done} ${kind} #${int(x?.number ?? 0, "Number")} in ${repo}: ${line(x?.title)}`, url(x?.html_url)].filter(Boolean).join("\n");
  if (event === "pull_request" && ["opened", "reopened", "closed"].includes(d.action)) return item("pull request", d.pull_request, d.pull_request?.merged ? "merged" : d.action);
  if (event === "issues" && ["opened", "reopened", "closed"].includes(d.action)) return item("issue", d.issue, d.action);
  if (event === "release" && d.action === "published") return [`**${who}** released ${line(d.release?.name || d.release?.tag_name, 120)} in ${repo}`, url(d.release?.html_url)].filter(Boolean).join("\n");
  if (event === "workflow_run" && d.action === "completed" && d.workflow_run?.conclusion === "failure") return [`${line(d.workflow_run.name, 100)} failed on ${line(d.workflow_run.head_branch, 100)} in ${repo}`, url(d.workflow_run.html_url)].filter(Boolean).join("\n");
}
function webhooks(ctx) {
  const { db, route, limits, perms } = ctx;
  const mayManage = (user, channel) => {
    const c = db.get("select id,server_id,kind,thread_of from channels where id=?", channel);
    perms.needChannel(user, channel, P.VIEW | P.MANAGE_CHANNELS);
    need(c.server_id && c.kind === "text" && !c.thread_of, 400, "Webhooks are for text channels");
    return c;
  };
  const issue = (id) => {
    const token = (0, import_node_crypto6.randomBytes)(32).toString("base64url");
    db.run("update webhooks set hash=? where user_id=?", digest2(token), id);
    return `/api/hooks/${id}/${token}`;
  };
  route("GET", "/channels/:channel/webhooks", ({ user, p }) => {
    mayManage(user, p.channel);
    return { body: { webhooks: db.all('select w.user_id id,u.display name,m.display "by",w.used from webhooks w join users u on u.id=w.user_id join users m on m.id=w.created_by where channel_id=? order by w.user_id', p.channel) } };
  });
  route("POST", "/channels/:channel/webhooks", ({ user, p, body }) => {
    const c = mayManage(user, p.channel), name = text(body.name, "Name", { max: 32 });
    limits.take("webhook:" + user, 20, 3600);
    need(db.get("select count(*) n from webhooks where channel_id=?", c.id).n < 10, 400, "This channel already has 10 webhooks");
    const id = db.id();
    const path = db.tx(() => {
      db.run("insert into users(id,username,display,password,color,created) values(?,?,?,'webhook',?,?)", id, "hook:" + id.toString(36), name, id % 8, Date.now());
      db.run("insert into webhooks values(?,?,?,'',0)", id, c.id, user);
      return issue(id);
    });
    ctx.audit(c.server_id, user, "added webhook", name);
    return { status: 201, body: { id, path } };
  });
  route("DELETE", "/webhooks/:webhook", ({ user, p }) => {
    const w = db.get("select user_id id,channel_id channel from webhooks where user_id=?", int(Number(p.webhook), "Webhook"));
    need(w, 404, "Webhook not found");
    const c = mayManage(user, w.channel);
    db.run("delete from webhooks where user_id=?", w.id);
    ctx.audit(c.server_id, user, "removed webhook", ctx.getUser(w.id).display);
    return { body: {} };
  });
  ctx.onLeave.push((user, server) => {
    if (server) db.run("delete from webhooks where created_by=? and channel_id in(select id from channels where server_id=?)", user, server);
  });
  ctx.raw.push(async (req, res, url, { ip }) => {
    const m = /^\/api\/hooks\/(\d{1,16})\/([\w-]{43})(\/github)?$/.exec(url.pathname);
    if (!m) return false;
    need(req.method === "POST", 405, "Send a POST request");
    limits.take("hook-ip:" + ip, 120, 60);
    const w = db.get("select user_id id,channel_id channel from webhooks where user_id=? and hash=?", +m[1], digest2(m[2]));
    need(w, 404, "Webhook not found");
    limits.take("hook:" + w.id, 30, 60);
    const body = await ctx.json(req, m[3] ? 2097152 : 65536), content = m[3] ? github(req.headers["x-github-event"], body) : body.content ?? body.text;
    if (content !== void 0 || !m[3]) {
      need(db.get("select 1 from webhooks where user_id=? and hash=?", w.id, digest2(m[2])), 404, "Webhook not found");
      ctx.post(w.id, w.channel, { content }, P.VIEW | P.SEND | P.MANAGE_MESSAGES);
      db.run("update webhooks set used=? where user_id=?", Date.now(), w.id);
    }
    res.writeHead(204).end();
    return true;
  });
}

// chat/server/account.js
var import_node_crypto7 = require("node:crypto");
var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
var STEP = 3e4;
function base32(bytes) {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = value << 8 | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[value >>> bits - 5 & 31];
      bits -= 5;
    }
    value &= 255;
  }
  return bits ? out + ALPHABET[value << 5 - bits & 31] : out;
}
function totp(secret, step) {
  const at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(step));
  const h = (0, import_node_crypto7.createHmac)("sha1", secret).update(at).digest(), i = h[19] & 15;
  return String((h.readUInt32BE(i) & 2147483647) % 1e6).padStart(6, "0");
}
var digest3 = (c) => (0, import_node_crypto7.createHash)("sha256").update(c).digest("base64url");
var same = (a, b) => (0, import_node_crypto7.timingSafeEqual)(Buffer.from(a), Buffer.from(b));
function account(ctx) {
  const { db, route, limits, auth: auth2 } = ctx;
  const active = (user) => db.get("select * from totp where user_id=? and active=1", user);
  function matches(row, code) {
    const now = Math.floor(Date.now() / STEP);
    for (const step of [now - 1, now, now + 1]) if (step > row.last && same(totp(Buffer.from(row.secret, "base64url"), step), code)) {
      db.run("update totp set last=? where user_id=?", step, row.user_id);
      return true;
    }
    return false;
  }
  function accept(user, value) {
    const code = typeof value === "string" ? value.replace(/[\s-]/g, "").toLowerCase() : "";
    if (/^\d{6}$/.test(code)) return matches(active(user), code);
    return code.length === 16 && !!db.run("delete from recovery where user_id=? and hash=?", user, digest3(code)).changes;
  }
  ctx.secondStep = (user, code) => {
    if (!active(user)) return true;
    if (code === void 0 || code === "") return false;
    limits.take("code:" + user, 10, 300);
    need(accept(user, code), 401, "That code is not right, or was already used");
    return true;
  };
  const fresh = (user) => {
    db.run("delete from recovery where user_id=?", user);
    const codes = Array.from({ length: 8 }, () => (0, import_node_crypto7.randomBytes)(8).toString("hex"));
    for (const c of codes) db.run("insert into recovery values(?,?)", user, digest3(c));
    return codes.map((c) => c.match(/.{4}/g).join("-"));
  };
  ctx.extend.push((user) => ({ twoStep: !!active(user) }));
  route("POST", "/me/totp", async ({ user, body }) => {
    limits.take("password:" + user, 5, 300);
    await auth2.confirm(user, body.password);
    need(!active(user), 400, "Two-step sign-in is already on");
    const secret = (0, import_node_crypto7.randomBytes)(20);
    db.run("insert into totp values(?,?,0,0) on conflict do update set secret=excluded.secret,last=0 where active=0", user, secret.toString("base64url"));
    const key = base32(secret);
    return { body: { key, uri: `otpauth://totp/OpenStream%20Chat:${encodeURIComponent(ctx.getUser(user).username)}?secret=${key}&issuer=OpenStream%20Chat` } };
  });
  route("POST", "/me/totp/confirm", ({ user, body }) => {
    limits.take("code:" + user, 10, 300);
    const row = db.get("select * from totp where user_id=? and active=0", user);
    need(row, 400, "Start again");
    need(/^\d{6}$/.test(String(body.code ?? "").replace(/\s/g, "")) && matches(row, String(body.code).replace(/\s/g, "")), 400, "That code is not right. Check that your phone sets its time automatically.");
    const codes = db.tx(() => {
      db.run("update totp set active=1 where user_id=?", user);
      return fresh(user);
    });
    ctx.gateway.resync([user]);
    return { body: { codes } };
  });
  route("POST", "/me/totp/off", async ({ user, body }) => {
    limits.take("password:" + user, 5, 300);
    await auth2.confirm(user, body.password);
    need(ctx.secondStep(user, body.code), 400, "Enter a code from your app, or a recovery code");
    db.tx(() => {
      db.run("delete from totp where user_id=?", user);
      db.run("delete from recovery where user_id=?", user);
    });
    ctx.gateway.resync([user]);
    return { body: {} };
  });
  const name = (hash) => digest3("device:" + hash).slice(0, 16);
  route("GET", "/me/devices", ({ user, session }) => {
    const live = new Set(ctx.gateway.connections(user).map((c) => c.session));
    return { body: { devices: db.all("select hash,created,seen,agent from sessions where user_id=? order by seen desc", user).map((s) => ({ id: name(s.hash), created: s.created, seen: s.seen, agent: s.agent, current: s.hash === session, online: live.has(s.hash) })) } };
  });
  const end = (user, list) => {
    for (const { hash } of list) {
      db.run("delete from sessions where hash=?", hash);
      ctx.gateway.drop(user, hash);
    }
    return { body: { signedOut: list.length } };
  };
  route("DELETE", "/me/devices/:device", ({ user, p }) => {
    const s = db.all("select hash from sessions where user_id=?", user).filter((s2) => name(s2.hash) === p.device);
    need(s.length, 404, "That device is already signed out");
    return end(user, s);
  });
  route("DELETE", "/me/devices", ({ user, session }) => end(user, db.all("select hash from sessions where user_id=? and hash<>?", user, session)));
}

// chat/server/events.js
var YEAR = 366 * 864e5;
var KEEP = 6 * 36e5;
function events(ctx) {
  const { db, route, limits, perms } = ctx;
  const list = (server) => perms.memo("events" + server, () => db.all('select id,name,details,place,starts,created_by "by",(select json_group_array(user_id) from going where event_id=events.id) going from events where server_id=? order by starts,id', server).map((e) => ({ ...e, going: JSON.parse(e.going) })));
  const seen = (user, e) => !e.place || !!(perms.channel(user, e.place) & P.VIEW);
  ctx.extend.push((user, out) => {
    for (const s of out.servers) s.events = list(s.id).filter((e) => e.starts > Date.now() - KEEP && seen(user, e));
    return {};
  });
  let timer;
  const wake = () => {
    clearTimeout(timer);
    if (ctx.closed) return;
    const now = Date.now(), due = db.all("select id,server_id server,name,place,starts from events where told=0 and starts<=?", now);
    if (due.length) db.run("update events set told=1 where told=0 and starts<=?", now);
    db.run("delete from events where starts<?", now - 864e5);
    for (const e of due) if (now - e.starts < 9e5) for (const { id } of db.all("select user_id id from going where event_id=?", e.id)) {
      if (!seen(id, e)) continue;
      const channel = e.place ?? db.all("select id from channels where server_id=? and kind='text' and thread_of is null order by position,id", e.server).find((c) => perms.channel(id, c.id) & P.VIEW)?.id;
      ctx.gateway.toUsers([id], "event", { id: e.id, server: e.server, name: e.name, channel });
      ctx.pushTo?.(id, { title: e.name, body: "Starting now", channel }, 900);
    }
    const next = db.get("select min(starts) t from events where told=0").t;
    if (next) {
      timer = setTimeout(wake, Math.min(Math.max(20, next - Date.now()), 36e5));
      timer.unref();
    }
  };
  setImmediate(wake);
  const changed = (server) => {
    perms.clear();
    ctx.gateway.resync(ctx.gateway.membersOf(server));
    wake();
  };
  const find = (user, id) => {
    const e = db.get("select * from events where id=?", int(Number(id), "Event"));
    need(e && perms.server(user, e.server_id) && seen(user, e), 404, "Event not found");
    return e;
  };
  const mayChange = (user, e) => need(e.created_by === user || perms.server(user, e.server_id) & P.MANAGE_SERVER, 403, "Only the person who planned this can change it");
  function read(user, server, b) {
    const starts = int(b.starts, "Start time"), place = b.place ? int(b.place, "Voice channel") : null;
    need(starts > Date.now() && starts < Date.now() + YEAR, 400, "Pick a time within the next year");
    if (place) need(db.get("select 1 from channels where id=? and server_id=? and kind='voice'", place, server) && perms.channel(user, place) & P.VIEW, 400, "Pick a voice channel in this server");
    return [text(b.name, "Name", { max: 80 }), text(b.details ?? "", "Details", { min: 0, max: 500 }), place, starts];
  }
  route("POST", "/servers/:server/events", ({ user, p, body }) => {
    const server = Number(p.server);
    perms.needServer(user, server, P.SEND);
    limits.take("event:" + user, 10, 600);
    const v = read(user, server, body), id = db.id();
    need(db.get("select count(*) n from events where server_id=? and told=0", server).n < 50, 400, "This server already has 50 planned events");
    db.tx(() => {
      db.run("insert into events(id,server_id,created_by,name,details,place,starts) values(?,?,?,?,?,?,?)", id, server, user, ...v);
      db.run("insert into going values(?,?)", id, user);
    });
    changed(server);
    return { status: 201, body: { id } };
  });
  route("PATCH", "/events/:event", ({ user, p, body }) => {
    const e = find(user, p.event);
    mayChange(user, e);
    perms.needServer(user, e.server_id, P.SEND);
    db.run("update events set name=?,details=?,place=?,starts=?,told=0 where id=?", ...read(user, e.server_id, body), e.id);
    changed(e.server_id);
    return { body: {} };
  });
  route("DELETE", "/events/:event", ({ user, p }) => {
    const e = find(user, p.event);
    mayChange(user, e);
    db.run("delete from events where id=?", e.id);
    changed(e.server_id);
    return { body: {} };
  });
  route("PUT", "/events/:event/going", ({ user, p, body }) => {
    limits.take("going:" + user, 20, 60);
    const e = find(user, p.event);
    if (body.going === true) db.run("insert into going values(?,?) on conflict do nothing", e.id, user);
    else db.run("delete from going where event_id=? and user_id=?", e.id, user);
    changed(e.server_id);
    return { body: {} };
  });
  ctx.onLeave.push((user, server) => server && db.run("delete from going where user_id=? and event_id in(select id from events where server_id=?)", user, server));
  ctx.beforePost.push((user, channel, body) => {
    if (body.forward === void 0) return;
    const m = ctx.visibleMessage(user, int(body.forward, "Message"));
    need(!m.sealed && !isPrivate(db.get("select kind from channels where id=?", channel).kind), 400, "Direct messages are encrypted and cannot be forwarded this way");
    need(m.content && !db.get("select 1 from polls where message_id=?", m.id), 400, "Only messages with text can be forwarded");
    need(!body.files?.length && body.poll === void 0 && body.reply === void 0, 400, "Send that separately");
    body.content = m.content;
    body.source = db.get("select author_id a from forwards where message_id=?", m.id)?.a ?? m.author_id;
  });
  ctx.onPost.push((_, __, id, body) => {
    if (body.forward !== void 0) db.run("insert into forwards values(?,?)", id, body.source);
  });
  ctx.decorate.push((rows) => {
    const by = new Map(rows.map((m) => [m.id, m]));
    for (const f of db.all("select f.message_id id,u.display name from forwards f join users u on u.id=f.author_id where message_id in(select value from json_each(?))", JSON.stringify([...by.keys()]))) by.get(f.id).forward = f.name;
  });
}

// chat/server/polls.js
function polls(ctx) {
  const { db, route, limits } = ctx;
  const counts = (id, n) => {
    const c = Array(n).fill(0);
    for (const r of db.all("select option,count(*) n from votes where message_id=? group by option", id)) c[r.option] = r.n;
    return c;
  };
  ctx.beforePost.push((_, channel, body) => {
    if (body.poll === void 0) return;
    const { options, multi, hours } = body.poll ?? {};
    need(Array.isArray(options) && options.length >= 2 && options.length <= 10, 400, "A poll needs 2 to 10 options");
    const clean = options.map((o) => text(o, "Option", { max: 100 }));
    need(new Set(clean.map((o) => o.toLowerCase())).size === clean.length, 400, "Every option must be different");
    if (isPrivate(db.get("select kind from channels where id=?", channel).kind)) need(clean.every((o, i) => o === String(i + 1)), 400, "Poll options in a direct message must be encrypted");
    else text(body.content ?? "", "Question", { max: 300 });
    body.poll = { options: clean, multi: multi === true, hours: int(hours ?? 24, "Length", { min: 1, max: 720 }) };
  });
  ctx.onPost.push((_, __, id, body) => {
    if (body.poll) db.run("insert into polls values(?,?,?,?)", id, JSON.stringify(body.poll.options), +body.poll.multi, Date.now() + body.poll.hours * 36e5);
  });
  ctx.decorate.push((list, viewer) => {
    const by = new Map(list.map((m) => [m.id, m]));
    for (const p of db.all("select * from polls where message_id in(select value from json_each(?))", JSON.stringify([...by.keys()]))) {
      const options = JSON.parse(p.options);
      by.get(p.message_id).poll = { options, multi: !!p.multi, closes: p.closes, counts: counts(p.message_id, options.length), mine: viewer ? db.all("select option from votes where message_id=? and user_id=?", p.message_id, viewer).map((v) => v.option) : [] };
    }
  });
  route("PUT", "/messages/:message/vote", ({ user, p, body }) => {
    limits.take("vote:" + user, 20, 20);
    const m = ctx.visibleMessage(user, p.message, P.SEND), poll = db.get("select * from polls where message_id=?", m.id);
    need(poll, 404, "Poll not found");
    need(poll.closes > Date.now(), 400, "This poll has ended");
    const n = JSON.parse(poll.options).length, picks = body.options;
    need(Array.isArray(picks) && picks.every((i) => Number.isInteger(i) && i >= 0 && i < n) && new Set(picks).size === picks.length && (poll.multi || picks.length < 2), 400, "That choice is not valid");
    db.tx(() => {
      db.run("delete from votes where message_id=? and user_id=?", m.id, user);
      for (const i of picks) db.run("insert into votes values(?,?,?)", m.id, user, i);
    });
    ctx.gateway.toChannel(m.channel_id, "poll", { id: m.id, channel: m.channel_id, counts: counts(m.id, n) });
    ctx.gateway.toUsers([user], "vote", { id: m.id, channel: m.channel_id, mine: picks });
    return { body: {} };
  });
}

// chat/server/threads.js
function threads(ctx) {
  const { db, perms, route, limits } = ctx;
  const summary = (id) => {
    const t = db.get("select id,name,last_message last,(select count(*) from messages where channel_id=channels.id) count from channels where thread_of=?", id);
    return t ?? void 0;
  };
  ctx.decorate.push((list) => {
    const by = new Map(list.map((m) => [m.id, m]));
    for (const t of db.all("select thread_of,id,name,last_message last,(select count(*) from messages where channel_id=channels.id) count from channels where thread_of in(select value from json_each(?))", JSON.stringify([...by.keys()]))) {
      const { thread_of, ...rest } = t;
      by.get(thread_of).thread = rest;
    }
  });
  route("POST", "/messages/:message/thread", ({ user, p, body }) => {
    const m = ctx.visibleMessage(user, p.message, P.VIEW | P.SEND), c = db.get("select * from channels where id=?", m.channel_id);
    need(c.server_id && !c.thread_of, 400, "Threads start from a message in a server channel");
    const old = summary(m.id);
    if (old) return { body: { id: old.id } };
    limits.take("thread:" + user, 10, 600);
    need(db.get("select count(*) n from channels where server_id=? and thread_of is not null", c.server_id).n < 500, 400, "This server has reached the 500 thread limit. Delete some old threads first.");
    const id = db.id(), name = text(body.name, "Thread name", { max: 60 });
    db.run("insert into channels(id,server_id,kind,name,parent_id,thread_of) values(?,?,'text',?,?,?)", id, c.server_id, name, c.id, m.id);
    perms.clear();
    ctx.joined(c.server_id);
    update(id);
    return { status: 201, body: { id } };
  });
  function update(id) {
    const t = db.get("select parent_id,thread_of from channels where id=?", id);
    if (t?.thread_of && t.parent_id) ctx.gateway.toChannel(t.parent_id, "thread", { id: t.thread_of, channel: t.parent_id, thread: summary(t.thread_of) });
  }
  const soon = (channel) => {
    if (db.get("select thread_of from channels where id=?", channel)?.thread_of) setImmediate(() => {
      if (!ctx.closed) update(channel);
    });
  };
  ctx.onPost.push((_, channel) => soon(channel));
  ctx.onMessageDelete.push((_, channel) => soon(channel));
}

// chat/server/social.js
var CHANNEL_BITS = P.VIEW | P.SEND | P.MANAGE_MESSAGES | P.CONNECT | P.STREAM | P.MENTION_ALL | P.ATTACH;
function social(ctx) {
  const { db, perms, route, limits, getUser } = ctx;
  const relation = (a, b) => db.get("select kind from relations where user_id=? and other_id=?", a, b)?.kind;
  const relate = (a, b, kind) => kind ? db.run("insert into relations values(?,?,?) on conflict do update set kind=excluded.kind", a, b, kind) : db.run("delete from relations where user_id=? and other_id=?", a, b);
  const blocked = (a, b) => relation(a, b) === "block" || relation(b, a) === "block";
  ctx.blocked = blocked;
  ctx.extend.push((user, out) => {
    const relations = db.all("select other_id id,kind from relations where user_id=?", user), known = new Set(out.users.map((u) => u.id));
    for (const r of relations) if (!known.has(r.id)) {
      out.users.push(getUser(r.id));
      if (r.kind === "friend" && ctx.gateway.visible(r.id)) out.online.push(r.id);
    }
    const { dms, requests } = db.get("select dms,requests from users where id=?", user);
    return { relations, privacy: { dms: !!dms, requests: !!requests } };
  });
  const other = (user, id) => {
    need(id !== user && getUser(id), 404, "User not found");
    return id;
  };
  const refresh = (...ids) => {
    perms.clear();
    ctx.gateway.resync(ids);
  };
  route("POST", "/friends", ({ user, body }) => {
    limits.take("friend:" + user, 20, 600);
    const name = text(body.username, "Username", { max: 33 }).replace(/^@/, ""), id = db.get("select id from users where username=?", name)?.id;
    need(id, 404, "Nobody here uses that username");
    other(user, id);
    need(relation(user, id) !== "block", 400, "Unblock them first");
    need(relation(user, id) !== "friend", 400, "You are already friends");
    if (relation(id, user) === "block") return { body: { state: "out" } };
    const match = relation(user, id) === "in";
    need(match || db.get("select requests from users where id=?", id).requests, 403, "This person does not accept friend requests");
    db.tx(() => {
      relate(user, id, match ? "friend" : "out");
      relate(id, user, match ? "friend" : "in");
    });
    refresh(user, id);
    return { body: { state: match ? "friend" : "out" } };
  });
  route("PUT", "/me/privacy", ({ user, body }) => {
    for (const k of ["dms", "requests"]) if (body[k] !== void 0) {
      need(typeof body[k] === "boolean", 400, "That setting is not valid");
      db.run(`update users set ${k}=? where id=?`, +body[k], user);
    }
    ctx.gateway.resync([user]);
    return { body: {} };
  });
  route("PUT", "/friends/:user", ({ user, p }) => {
    need(relation(user, p.user) === "in", 404, "That request is no longer open");
    db.tx(() => {
      relate(user, p.user, "friend");
      relate(p.user, user, "friend");
    });
    refresh(user, p.user);
    return { body: {} };
  });
  const drop = (user, id) => {
    if (relation(user, id) !== "block") relate(user, id);
    if (relation(id, user) !== "block") relate(id, user);
  };
  route("DELETE", "/friends/:user", ({ user, p }) => {
    db.tx(() => drop(user, p.user));
    refresh(user, p.user);
    return { body: {} };
  });
  route("PUT", "/blocks/:user", ({ user, p }) => {
    other(user, p.user);
    db.tx(() => {
      drop(user, p.user);
      relate(user, p.user, "block");
    });
    refresh(user, p.user);
    return { body: {} };
  });
  route("DELETE", "/blocks/:user", ({ user, p }) => {
    if (relation(user, p.user) === "block") relate(user, p.user);
    refresh(user, p.user);
    return { body: {} };
  });
  const recipients = (c) => db.all("select user_id id from recipients where channel_id=?", c).map((r) => r.id);
  const reachable = (user, id) => {
    other(user, id);
    need(!blocked(user, id) && (relation(user, id) === "friend" || db.get("select 1 from members a join members b on a.server_id=b.server_id where a.user_id=? and b.user_id=?", user, id)), 403, "You can only message friends and people who share a server with you");
    need(relation(user, id) === "friend" || db.get("select dms from users where id=?", id).dms, 403, `${getUser(id).display} only accepts messages from friends`);
  };
  route("POST", "/dms", ({ user, body }) => {
    limits.take("dm:" + user, 20, 600);
    need(Array.isArray(body.users), 400, "Choose who to message");
    const ids = [...new Set(body.users.map((u) => int(u, "User")))];
    need(ids.length > 0 && ids.length < 10, 400, "Choose between 1 and 9 people");
    if (ids.length === 1) {
      const old = db.get("select c.id from channels c join recipients a on a.channel_id=c.id and a.user_id=? join recipients b on b.channel_id=c.id and b.user_id=? where c.kind='dm'", user, ids[0]);
      if (old) return { body: { id: old.id } };
    }
    for (const id2 of ids) reachable(user, id2);
    const id = db.id();
    db.tx(() => {
      db.run("insert into channels(id,kind,name) values(?,?,?)", id, ids.length > 1 ? "group" : "dm", ids.length > 1 && body.name ? text(body.name, "Name", { max: 60 }) : "");
      for (const u of [user, ...ids]) db.run("insert into recipients values(?,?)", id, u);
    });
    perms.clear();
    refresh(user, ...ids);
    return { status: 201, body: { id } };
  });
  const group = (user, id) => {
    perms.needChannel(user, id);
    need(db.get("select kind from channels where id=?", id).kind === "group", 400, "This is not a group");
  };
  route("PATCH", "/groups/:channel", ({ user, p, body }) => {
    group(user, p.channel);
    db.run("update channels set name=? where id=?", text(body.name ?? "", "Name", { min: 0, max: 60 }), p.channel);
    refresh(...recipients(p.channel));
    return { body: {} };
  });
  route("PUT", "/groups/:channel/:user", ({ user, p }) => {
    group(user, p.channel);
    reachable(user, p.user);
    need(recipients(p.channel).length < 10, 400, "A group can have at most 10 people");
    db.run("insert or ignore into recipients values(?,?)", p.channel, p.user);
    perms.clear();
    refresh(...recipients(p.channel));
    return { body: {} };
  });
  route("DELETE", "/groups/:channel", ({ user, p }) => {
    group(user, p.channel);
    db.run("delete from recipients where channel_id=? and user_id=?", p.channel, user);
    const left = recipients(p.channel);
    if (!left.length) {
      for (const f of ctx.onChannelDelete) f(p.channel);
      db.run("delete from channels where id=?", p.channel);
    }
    perms.clear();
    for (const f of ctx.onLeave) f(user);
    refresh(user, ...left);
    return { body: {} };
  });
  const audit = (server, user, action, detail = "") => db.run("insert into audit(server_id,user_id,action,detail,time) values(?,?,?,?,?)", server, user, action, String(detail).slice(0, 300), Date.now());
  ctx.audit = audit;
  const lower = (user, role) => need(role.position < perms.rank(user, role.server_id), 403, "That role is not below yours");
  function roleFor(user, id) {
    const r = db.get("select * from roles where id=?", id);
    need(r && perms.server(user, r.server_id), 404, "Role not found");
    perms.needServer(user, r.server_id, P.MANAGE_ROLES);
    lower(user, r);
    return r;
  }
  const grant = (user, server, old, next) => need(!((old ^ next) & ~perms.server(user, server)), 403, "You cannot change permissions you do not have");
  const color = (v) => {
    if (v === "") return v;
    need(typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v), 400, "Color is not valid");
    return v.toLowerCase();
  };
  const done = (server) => {
    perms.clear();
    ctx.joined(server);
    return { body: {} };
  };
  route("POST", "/servers/:server/roles", ({ user, p, body }) => {
    perms.needServer(user, p.server, P.MANAGE_ROLES);
    need(db.get("select count(*) n from roles where server_id=?", p.server).n < 50, 400, "A server can have at most 50 roles");
    const id = db.id(), name = text(body.name, "Role name", { max: 40 });
    db.tx(() => {
      db.run("update roles set position=position+1 where server_id=? and everyone=0", p.server);
      db.run("insert into roles(id,server_id,name,color,position,perms) values(?,?,?,?,1,0)", id, p.server, name, color(body.color ?? ""));
      audit(p.server, user, "created the role", name);
    });
    done(p.server);
    return { status: 201, body: { id } };
  });
  route("PATCH", "/roles/:role", ({ user, p, body }) => {
    const r = roleFor(user, p.role), bits = body.perms === void 0 ? r.perms : int(body.perms, "Permissions", { max: ALL });
    grant(user, r.server_id, r.perms, bits);
    need(!r.everyone || body.name === void 0 || body.name === r.name, 400, "This role cannot be renamed");
    db.run("update roles set name=?,color=?,perms=? where id=?", body.name === void 0 ? r.name : text(body.name, "Role name", { max: 40 }), r.everyone || body.color === void 0 ? r.color : color(body.color), bits, r.id);
    audit(r.server_id, user, "changed the role", r.name);
    return done(r.server_id);
  });
  route("POST", "/roles/:role/move", ({ user, p, body }) => {
    const r = roleFor(user, p.role);
    need(!r.everyone, 400, "This role stays at the bottom");
    const n = db.get(body.up === true ? "select * from roles where server_id=? and everyone=0 and position>? order by position limit 1" : "select * from roles where server_id=? and everyone=0 and position<? order by position desc limit 1", r.server_id, r.position);
    if (!n) return { body: {} };
    lower(user, n);
    db.tx(() => {
      db.run("update roles set position=? where id=?", n.position, r.id);
      db.run("update roles set position=? where id=?", r.position, n.id);
    });
    return done(r.server_id);
  });
  route("DELETE", "/roles/:role", ({ user, p }) => {
    const r = roleFor(user, p.role);
    need(!r.everyone, 400, "This role cannot be deleted");
    db.run("delete from roles where id=?", r.id);
    audit(r.server_id, user, "deleted the role", r.name);
    return done(r.server_id);
  });
  const assign = (on) => ({ user, p }) => {
    const r = roleFor(user, p.role);
    need(!r.everyone, 400, "Everyone already has this role");
    need(r.server_id === p.server && perms.server(p.user, p.server), 404, "Member not found");
    if (on) grant(user, p.server, 0, r.perms);
    if (on) db.run("insert or ignore into member_roles values(?,?,?)", r.id, p.server, p.user);
    else db.run("delete from member_roles where role_id=? and user_id=?", r.id, p.user);
    audit(p.server, user, on ? "gave a role" : "removed a role", `${r.name} \xB7 ${getUser(p.user).display}`);
    return done(p.server);
  };
  route("PUT", "/servers/:server/members/:user/roles/:role", assign(true));
  route("DELETE", "/servers/:server/members/:user/roles/:role", assign(false));
  route("GET", "/channels/:channel/overrides", ({ user, p }) => {
    const c = ctx.serverChannel(user, p.channel, P.MANAGE_CHANNELS);
    return { body: { overrides: db.all("select role_id role,allow,deny from channel_overrides where channel_id=?", c.id) } };
  });
  route("PUT", "/channels/:channel/overrides/:role", ({ user, p, body }) => {
    const c = ctx.serverChannel(user, p.channel, P.MANAGE_CHANNELS), r = roleFor(user, p.role);
    need(!c.thread_of, 400, "A thread uses the permissions of its channel");
    need(r.server_id === c.server_id, 404, "Role not found");
    const allow = int(body.allow, "Permissions", { max: ALL }), deny = int(body.deny, "Permissions", { max: ALL }), old = db.get("select allow,deny from channel_overrides where channel_id=? and role_id=?", c.id, r.id) ?? { allow: 0, deny: 0 };
    need(!((allow | deny) & ~CHANNEL_BITS) && !(allow & deny), 400, "Permissions are not valid");
    grant(user, c.server_id, old.allow, allow);
    grant(user, c.server_id, old.deny, deny);
    if (allow | deny) db.run("insert into channel_overrides values(?,?,?,?) on conflict do update set allow=excluded.allow,deny=excluded.deny", c.id, r.id, allow, deny);
    else db.run("delete from channel_overrides where channel_id=? and role_id=?", c.id, r.id);
    audit(c.server_id, user, "changed permissions in", c.name);
    return done(c.server_id);
  });
  const target = (user, server, id, bit) => {
    perms.needServer(user, server, bit);
    need(id !== user, 400, "You cannot do that to yourself");
    need(perms.rank(id, server) < perms.rank(user, server), 403, "That person is not below you");
  };
  route("DELETE", "/servers/:server/members/:user", ({ user, p }) => {
    target(user, p.server, p.user, P.KICK);
    need(perms.server(p.user, p.server), 404, "Member not found");
    audit(p.server, user, "removed", getUser(p.user).display);
    ctx.remove(p.user, p.server);
    return { body: {} };
  });
  route("PUT", "/servers/:server/members/:user/nick", ({ user, p, body }) => {
    if (p.user === user) perms.needServer(user, p.server, 0);
    else target(user, p.server, p.user, P.KICK);
    need(perms.server(p.user, p.server), 404, "Member not found");
    limits.take("nick:" + user, 20, 600);
    const nick = text(body.nick ?? "", "Nickname", { min: 0, max: 32 }) || null;
    db.run("update members set nick=? where server_id=? and user_id=?", nick, p.server, p.user);
    if (p.user !== user) audit(p.server, user, nick ? "gave a nickname to" : "cleared the nickname of", getUser(p.user).display);
    perms.clear();
    ctx.joined(p.server);
    return { body: {} };
  });
  route("PUT", "/servers/:server/owner", async ({ user, p, body }) => {
    const owns = () => db.get("select owner_id from servers where id=?", p.server)?.owner_id === user;
    perms.needServer(user, p.server, 0);
    need(owns(), 403, "Only the owner can do that");
    limits.take("password:" + user, 5, 300);
    await ctx.auth.confirm(user, body.password);
    const to = int(body.user, "Person");
    need(owns(), 403, "Only the owner can do that");
    need(to !== user, 400, "You already own this server");
    need(perms.server(to, p.server), 404, "Member not found");
    db.run("update servers set owner_id=? where id=?", to, p.server);
    db.run("delete from timeouts where server_id=? and user_id=?", p.server, to);
    audit(p.server, user, "handed the server to", getUser(to).display);
    perms.clear();
    ctx.joined(p.server);
    return { body: {} };
  });
  let timer;
  const wake = () => {
    clearTimeout(timer);
    if (ctx.closed) return;
    const over = db.all("select server_id,user_id from timeouts where until<=?", Date.now());
    if (over.length) {
      db.run("delete from timeouts where until<=?", Date.now());
      perms.clear();
      for (const s of new Set(over.map((o) => o.server_id))) ctx.joined(s);
    }
    const next = db.get("select min(until) t from timeouts").t;
    if (next) {
      timer = setTimeout(wake, Math.min(Math.max(20, next - Date.now()), 36e5));
      timer.unref();
    }
  };
  setImmediate(wake);
  ctx.extend.push((user, out) => {
    for (const s of out.servers) {
      s.timeout = perms.timeout(user, s.id) || void 0;
      if (s.perms & P.KICK) s.timeouts = perms.memo("timeouts" + s.id, () => Object.fromEntries(db.all("select user_id,until from timeouts where server_id=?", s.id).map((t) => [t.user_id, t.until])));
    }
    return {};
  });
  route("PUT", "/servers/:server/members/:user/timeout", ({ user, p, body }) => {
    target(user, p.server, p.user, P.KICK);
    need(perms.server(p.user, p.server), 404, "Member not found");
    need(!(perms.server(p.user, p.server) & P.ADMIN), 400, "Administrators cannot be timed out");
    const minutes = int(body.minutes, "Length", { min: 1, max: 40320 });
    db.run("insert into timeouts values(?,?,?) on conflict do update set until=excluded.until", p.server, p.user, Date.now() + minutes * 6e4);
    audit(p.server, user, "timed out", `${getUser(p.user).display} \xB7 ${minutes < 60 ? minutes + " min" : minutes < 1440 ? Math.round(minutes / 60) + " h" : Math.round(minutes / 1440) + " d"}`);
    done(p.server);
    wake();
    return { body: {} };
  });
  route("DELETE", "/servers/:server/members/:user/timeout", ({ user, p }) => {
    target(user, p.server, p.user, P.KICK);
    if (db.run("delete from timeouts where server_id=? and user_id=?", p.server, p.user).changes) {
      audit(p.server, user, "ended the timeout of", getUser(p.user)?.display);
      done(p.server);
    }
    return { body: {} };
  });
  route("PUT", "/servers/:server/bans/:user", ({ user, p, body }) => {
    target(user, p.server, p.user, P.BAN);
    need(getUser(p.user) && !getUser(p.user).bot, 404, "User not found");
    const reason = text(body.reason ?? "", "Reason", { min: 0, max: 200 });
    db.tx(() => {
      db.run("insert or replace into bans values(?,?,?)", p.server, p.user, reason);
      db.run("delete from invites where server_id=? and creator_id=?", p.server, p.user);
      audit(p.server, user, "banned", getUser(p.user).display + (reason ? " \xB7 " + reason : ""));
    });
    ctx.remove(p.user, p.server);
    return { body: {} };
  });
  route("DELETE", "/servers/:server/bans/:user", ({ user, p }) => {
    perms.needServer(user, p.server, P.BAN);
    if (db.run("delete from bans where server_id=? and user_id=?", p.server, p.user).changes) audit(p.server, user, "unbanned", getUser(p.user).display);
    return { body: {} };
  });
  route("GET", "/servers/:server/bans", ({ user, p }) => {
    perms.needServer(user, p.server, P.BAN);
    return { body: { bans: db.all(`select ${publicUser},reason from bans join users on id=user_id where server_id=?`, p.server) } };
  });
  route("GET", "/servers/:server/invites", ({ user, p }) => {
    const all = perms.needServer(user, p.server, 0) & P.MANAGE_SERVER;
    return { body: { invites: db.all("select code,creator_id creator,u.display who,expires,max_uses max,uses,channel_id channel from invites join users u on u.id=creator_id where server_id=? and (expires is null or expires>?) and (max_uses is null or uses<max_uses) and (?=1 or creator_id=?)", p.server, Date.now(), all ? 1 : 0, user) } };
  });
  route("DELETE", "/servers/:server/invites/:code", ({ user, p }) => {
    const all = perms.needServer(user, p.server, 0) & P.MANAGE_SERVER;
    need(db.run("delete from invites where server_id=? and code=? and (?=1 or creator_id=?)", p.server, p.code, all ? 1 : 0, user).changes, 404, "Invite not found");
    return { body: {} };
  });
  route("DELETE", "/me", async ({ user, body }) => {
    limits.take("password:" + user, 5, 300);
    await ctx.auth.confirm(user, body.password);
    need(!db.get("select 1 from servers where owner_id=?", user), 400, "Delete the servers you own first, or hand them to someone else");
    const near = ctx.gateway.peersOf(user), old = db.all("select id from files where user_id=? and (kind='avatar' or kind='attachment' and message_id is null)", user);
    db.tx(() => {
      for (const t of ["sessions", "members", "recipients", "reads", "mentions", "reactions", "notify", "votes", "going", "totp", "recovery", "saved", "keys"]) db.run(`delete from ${t} where user_id=?`, user);
      db.run("delete from webhooks where created_by=?", user);
      db.run("delete from relations where user_id=?1 or other_id=?1", user);
      db.run("delete from invites where creator_id=?", user);
      for (const f of old) db.run("delete from files where id=?", f.id);
      db.run("update users set username=?,display='Deleted user',bio='',note='',status='online',avatar=null,password='deleted' where id=?", "deleted_" + user.toString(36), user);
    });
    ctx.eraseFiles(old);
    ctx.gateway.drop(user);
    refresh(...near);
    return { token: "", body: {} };
  });
  route("GET", "/servers/:server/audit", ({ user, p }) => {
    perms.needServer(user, p.server, P.MANAGE_SERVER);
    return { body: { entries: db.all("select u.display who,action,detail,time from audit join users u on u.id=user_id where server_id=? order by audit.id desc limit 100", p.server) } };
  });
}

// chat/server/app.js
var types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
var COOKIE = "openstream_session";
function createApp({ beat, patience = { request: 6e4, upload: 3e4 }, database = ":memory:", origin, open: openSignup = false, trustProxy = false, publicDir, voice: voiceOptions, push: pushOptions, filesDir, maxFile, quota, log = console.error } = {}) {
  const db = open(database), perms = permissions(db), auth2 = auth(db), limits = limiter();
  const allowed = origin ? new URL(origin) : void 0;
  const setupCode = origin ? (0, import_node_crypto8.randomBytes)(15).toString("base64url") : void 0;
  const ctx = build({ db, perms, auth: auth2, limits, config: { open: openSignup, setupCode } });
  const calls = voice(ctx, voiceOptions);
  ctx.gateway = gateway({ db, perms, snapshot: ctx.snapshot, onMessage: (c, m) => m?.type === "focus" ? c.focused = m.data?.on === true : calls.onMessage(c, m), onOffline: calls.onOffline, beforeSync: calls.sweep, every: beat });
  social(ctx);
  ctx.raw = [];
  const temporary = filesDir ? void 0 : (0, import_node_fs2.mkdtempSync)((0, import_node_path2.join)((0, import_node_os.tmpdir)(), "openstream-chat-"));
  const uploads = files(ctx, { dir: filesDir ?? temporary, maxFile, quota, idle: patience.upload });
  search(ctx);
  keep(ctx);
  threads(ctx);
  polls(ctx);
  events(ctx);
  account(ctx);
  webhooks(ctx);
  keys(ctx);
  notify(ctx);
  const pushes = push(ctx, { log, ...pushOptions });
  const files2 = /* @__PURE__ */ new Map();
  if (publicDir && (0, import_node_fs2.existsSync)(publicDir)) {
    for (const f of (0, import_node_fs2.readdirSync)(publicDir)) if (types[(0, import_node_path2.extname)(f)]) {
      const body = (0, import_node_fs2.readFileSync)((0, import_node_path2.join)(publicDir, f)), type = types[(0, import_node_path2.extname)(f)];
      files2.set("/" + f, [type, body, /^(text|application|image.svg)/.test(type) ? (0, import_node_zlib.brotliCompressSync)(body, { params: { [import_node_zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : void 0, '"' + (0, import_node_crypto8.createHash)("sha256").update(body).digest("base64url").slice(0, 24) + '"']);
    }
  }
  const goodHost = (req) => {
    const host = req.headers.host ?? "";
    return allowed ? host === allowed.host : /^(localhost|127[.]0[.]0[.]1|\[::1\])(:\d+)?$/.test(host);
  };
  const secure = allowed?.protocol === "https:";
  const goodOrigin = (req) => req.headers.origin === (secure ? "https://" : "http://") + req.headers.host;
  const cookie = (req) => (req.headers.cookie ?? "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
  const address = (req) => trustProxy && req.headers["x-forwarded-for"]?.split(",").at(-1).trim() || req.socket.remoteAddress;
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(self),microphone=(self),display-capture=(self),geolocation=()",
    "Content-Security-Policy": "default-src 'self';img-src 'self' blob: data:;media-src 'self' blob:;style-src 'self' 'unsafe-inline';connect-src 'self';object-src 'none';base-uri 'none';frame-ancestors 'none';form-action 'self'",
    ...secure ? { "Strict-Transport-Security": "max-age=31536000" } : {}
  };
  async function json(req, max = 65536) {
    need((req.headers["content-type"] ?? "").startsWith("application/json"), 415, "Send JSON");
    const parts = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      need(size <= max, 413, "That is too large");
      parts.push(c);
    }
    try {
      const v = JSON.parse(Buffer.concat(parts));
      need(v && typeof v === "object" && !Array.isArray(v), 400, "Bad request");
      return v;
    } catch (e) {
      throw e instanceof Fail ? e : new Fail(400, "Bad request");
    }
  }
  ctx.json = json;
  async function api(req, res, url) {
    const session = auth2.session(cookie(req)), change = !["GET", "HEAD"].includes(req.method);
    if (change && !url.pathname.startsWith("/api/hooks/")) need(goodOrigin(req), 403, "Request came from another site");
    const info = { user: session?.user, session: session?.hash, ip: address(req), agent: req.headers["user-agent"], query: url.searchParams };
    for (const h of ctx.raw) if (await h(req, res, url, info)) return;
    const out = await ctx.handle(req.method, url.pathname, { ...info, body: change && (req.headers["content-length"] > 0 || req.headers["transfer-encoding"]) ? await json(req) : {} });
    const extra = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
    if (out.token !== void 0) extra["Set-Cookie"] = `${COOKIE}=${out.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${out.token ? 2592e3 : 0}${secure ? "; Secure" : ""}`;
    res.writeHead(out.status ?? 200, extra).end(JSON.stringify(out.body ?? out));
  }
  const server = import_node_http.default.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    const late = setTimeout(() => {
      if (!req.complete && !req.upload) req.destroy();
    }, patience.request);
    res.once("close", () => clearTimeout(late));
    try {
      need(goodHost(req), 421, "Unknown host");
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      need(["GET", "HEAD"].includes(req.method), 405, "Method not allowed");
      const page = url.pathname === "/" || /^[/]invite[/][\w-]+$/.test(url.pathname);
      const file = files2.get(page ? "/index.html" : url.pathname);
      need(file, 404, "Not found");
      const h = { "Content-Type": file[0], "Cache-Control": "no-cache", ETag: file[3], Vary: "Accept-Encoding" };
      if (req.headers["if-none-match"] === file[3]) return res.writeHead(304, h).end();
      const small = file[2] && /\bbr\b/.test(req.headers["accept-encoding"] ?? "");
      res.writeHead(200, { ...h, ...small ? { "Content-Encoding": "br" } : {} }).end(req.method === "HEAD" ? void 0 : small ? file[2] : file[1]);
    } catch (e) {
      if (!(e instanceof Fail) && !e.quiet && !["ERR_STREAM_PREMATURE_CLOSE", "ECONNRESET"].includes(e.code)) log(e);
      if (res.headersSent) return res.destroy();
      res.writeHead(e instanceof Fail ? e.status : 500, { "Content-Type": "application/json; charset=utf-8", ...req.complete ? {} : { Connection: "close" } }).end(JSON.stringify({ error: e instanceof Fail ? e.message : "Something went wrong" }));
    }
  });
  server.requestTimeout = 0;
  server.headersTimeout = 3e4;
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    const session = req.url === "/gateway" && goodHost(req) && goodOrigin(req) ? auth2.session(cookie(req)) : void 0;
    if (!session) return socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    if (ctx.gateway.connections(session.user).length >= 20) return socket.end("HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n");
    ctx.gateway.accept(req, socket, head, session);
  });
  return {
    server,
    ctx,
    db,
    setupCode: () => db.get("select 1 from users") ? void 0 : setupCode,
    listen: (port = 0, host = "127.0.0.1") => new Promise((ok, no) => {
      server.once("error", no);
      server.listen(port, host, () => ok(server.address().port));
    }),
    close: () => new Promise((ok) => {
      ctx.closed = true;
      ctx.gateway.close();
      limits.stop();
      uploads.close();
      pushes.close();
      server.close(() => {
        db.close();
        if (temporary) (0, import_node_fs2.rmSync)(temporary, { recursive: true, force: true });
        ok();
      });
      server.closeAllConnections();
    })
  };
}

// chat/server/stun.js
var import_node_dgram = require("node:dgram");
var COOKIE2 = 554869826;
function reply(msg, address, port) {
  if (msg.length < 20 || msg.length > 548 || msg.readUInt16BE(0) !== 1 || msg.readUInt32BE(4) !== COOKIE2 || msg.readUInt16BE(2) !== msg.length - 20) return;
  const v6 = address.includes(":") && !address.startsWith("::ffff:"), ip = v6 ? bytes6(address) : Buffer.from(address.replace("::ffff:", "").split(".").map(Number));
  const out = Buffer.alloc(28 + ip.length);
  out.writeUInt16BE(257, 0);
  out.writeUInt16BE(8 + ip.length, 2);
  msg.copy(out, 4, 4, 20);
  out.writeUInt16BE(32, 20);
  out.writeUInt16BE(4 + ip.length, 22);
  out[25] = v6 ? 2 : 1;
  out.writeUInt16BE(port ^ COOKIE2 >>> 16, 26);
  for (let i = 0; i < ip.length; i++) out[28 + i] = ip[i] ^ msg[4 + i];
  return out;
}
function bytes6(address) {
  const [a, b = ""] = address.split("%")[0].split("::"), left = a ? a.split(":") : [], right = b ? b.split(":") : [];
  const parts = address.includes("::") ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  return Buffer.concat(parts.map((p) => {
    const x = Buffer.alloc(2);
    x.writeUInt16BE(parseInt(p, 16));
    return x;
  }));
}
function stunServer(port, host) {
  const s = (0, import_node_dgram.createSocket)(host?.includes(":") ? "udp6" : "udp4");
  s.on("message", (m, from) => {
    const r = reply(m, from.address, from.port);
    if (r) s.send(r, from.port, from.address, () => {
    });
  });
  return new Promise((ok, no) => {
    s.once("error", no);
    s.bind(port, host, () => {
      s.off("error", no);
      s.on("error", () => {
      });
      ok(s);
    });
  });
}

// chat/server/backup.js
var import_node_fs3 = require("node:fs");
var import_node_sqlite2 = require("node:sqlite");
var import_node_child_process = require("node:child_process");
var import_node_path3 = require("node:path");
var NAME = /^openstream-(auto|manual)-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d$/;
var PART = /^openstream-(auto|manual)-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.part$/;
var backups = (dir, kind) => (0, import_node_fs3.existsSync)(dir) ? (0, import_node_fs3.readdirSync)(dir).filter((n) => NAME.test(n) && (!kind || n.startsWith(`openstream-${kind}-`))).sort((a, b) => a.slice(-19) < b.slice(-19) ? -1 : 1) : [];
var age = (name, now = Date.now()) => now - Date.parse(name.slice(-19).replace(/T(\d\d)-(\d\d)-(\d\d)$/, "T$1:$2:$3Z"));
async function backup(data, dir, { kind = "manual", keep: keep2, now = /* @__PURE__ */ new Date() } = {}) {
  const live = (0, import_node_path3.join)(data, "chat.db");
  if (!(0, import_node_fs3.existsSync)(live)) throw Error("No database found in " + data);
  const name = `openstream-${kind}-${now.toISOString().slice(0, 19).replaceAll(":", "-")}`, final = (0, import_node_path3.join)(dir, name), part = final + ".part";
  (0, import_node_fs3.mkdirSync)(dir, { recursive: true, mode: 448 });
  if ((0, import_node_fs3.existsSync)(final)) throw Error("A backup from this second already exists");
  for (const n of (0, import_node_fs3.readdirSync)(dir)) if (PART.test(n) && n.startsWith(`openstream-${kind}-`)) (0, import_node_fs3.rmSync)((0, import_node_path3.join)(dir, n), { recursive: true });
  (0, import_node_fs3.mkdirSync)((0, import_node_path3.join)(part, "files"), { recursive: true, mode: 448 });
  let missing = 0, files2 = 0;
  const source = new import_node_sqlite2.DatabaseSync(live, { readOnly: true, timeout: 5e3 });
  try {
    await (0, import_node_sqlite2.backup)(source, (0, import_node_path3.join)(part, "chat.db"), { rate: 2 ** 31 - 1 });
  } finally {
    source.close();
  }
  const copy = new import_node_sqlite2.DatabaseSync((0, import_node_path3.join)(part, "chat.db"));
  try {
    copy.exec("pragma journal_mode=delete");
    const check = copy.prepare("pragma quick_check").get();
    if (Object.values(check)[0] !== "ok") throw Error("The copied database is damaged: " + Object.values(check)[0]);
    const last = backups(dir).at(-1);
    for (const { id } of copy.prepare("select id from files").iterate()) {
      const to = (0, import_node_path3.join)(part, "files", id);
      try {
        if (!last) throw 0;
        (0, import_node_fs3.linkSync)((0, import_node_path3.join)(dir, last, "files", id), to);
        files2++;
        continue;
      } catch {
      }
      try {
        (0, import_node_fs3.copyFileSync)((0, import_node_path3.join)(data, "files", id), to, import_node_fs3.constants.COPYFILE_FICLONE);
        files2++;
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
        missing++;
      }
    }
  } finally {
    copy.close();
  }
  (0, import_node_fs3.renameSync)(part, final);
  if (keep2) for (const n of backups(dir, kind).slice(0, -keep2)) (0, import_node_fs3.rmSync)((0, import_node_path3.join)(dir, n), { recursive: true });
  return { path: final, files: files2, missing };
}
function daily(dir, run = () => (0, import_node_child_process.spawn)(process.execPath, [process.argv[1], "backup", "--auto"], { stdio: "inherit", windowsHide: true })) {
  let busy = false;
  const check = () => {
    const last = backups(dir, "auto").at(-1);
    if (busy || last && age(last) < 864e5) return;
    busy = true;
    const p = run();
    p.on("error", (e) => {
      busy = false;
      console.error("Backup failed: " + e.message);
    });
    p.on("exit", (code) => {
      busy = false;
      if (code) console.error("Backup failed. The next try is in one hour.");
    });
  };
  check();
  const timer = setInterval(check, 36e5);
  timer.unref();
  return () => clearInterval(timer);
}

// chat/server/main.js
var { PORT = 4790, HOST = "127.0.0.1", ORIGIN, DATA = "chat-data", OPEN_REGISTRATION, TRUST_PROXY, ICE_SERVERS, TURN_URLS, TURN_SECRET, STUN_PORT = ORIGIN ? "3478" : "0", VOICE_LIMIT = "10", MAX_UPLOAD_MB = "25", USER_QUOTA_MB = "2048", BACKUP_DIR, BACKUP_KEEP = "7", PUSH } = process.env;
async function resetPassword(name) {
  const path = (0, import_node_path4.join)(DATA, "chat.db");
  if (!name || !(0, import_node_fs4.existsSync)(path)) throw Error(name ? "No database found in " + DATA : "Give a username");
  const db = open(path), user = db.get("select id from users where username=?", name);
  try {
    if (!user) throw Error("Nobody uses that username");
    const password = (0, import_node_crypto9.randomBytes)(12).toString("base64url"), hash = await hashPassword(password);
    db.tx(() => {
      db.run("update users set password=? where id=?", hash, user.id);
      for (const t of ["sessions", "totp", "recovery"]) db.run(`delete from ${t} where user_id=?`, user.id);
    });
    console.log(`Temporary password for ${name}: ${password}
Two-step sign-in is off for them. Ask them to sign in and change it. Restart the server to disconnect devices that are still online.`);
  } finally {
    db.close();
  }
}
async function runBackup(arg) {
  const auto = arg === "--auto", dir = auto ? BACKUP_DIR : arg || BACKUP_DIR;
  if (!dir) throw Error("Give a folder for the backup, or set BACKUP_DIR");
  const keep2 = Math.max(1, Math.trunc(+BACKUP_KEEP) || 7), r = await backup(DATA, dir, auto ? { kind: "auto", keep: keep2 } : {});
  console.log(`Backed up to ${r.path} with ${r.files} files${r.missing ? `. ${r.missing} files were missing or deleted meanwhile` : ""}`);
}
async function main() {
  if (process.argv[2] === "backup") return runBackup(process.argv[3]);
  if (process.argv[2] === "reset-password") return resetPassword(process.argv[3]);
  if (!ORIGIN && !["127.0.0.1", "localhost", "::1"].includes(HOST)) {
    console.error("Set ORIGIN to the public address (for example https://chat.example.com) before listening on " + HOST);
    process.exit(1);
  }
  const ice = ICE_SERVERS ? JSON.parse(ICE_SERVERS) : [];
  let stun;
  if (+STUN_PORT && ORIGIN) try {
    stun = await stunServer(+STUN_PORT, process.env.STUN_HOST || "0.0.0.0");
    ice.push({ urls: `stun:${new URL(ORIGIN).hostname}:${STUN_PORT}` });
  } catch (e) {
    console.error(`Address lookup is off: UDP port ${STUN_PORT} is unavailable (${e.code})`);
  }
  if (!!TURN_URLS !== !!TURN_SECRET) {
    console.error("Set both TURN_URLS and TURN_SECRET");
    process.exit(1);
  }
  if (PUSH === "1" && !ORIGIN?.startsWith("https:")) console.error("PUSH needs an https ORIGIN, so it is off");
  (0, import_node_fs4.mkdirSync)(DATA, { recursive: true, mode: 448 });
  const app = createApp({ filesDir: (0, import_node_path4.join)(DATA, "files"), maxFile: +MAX_UPLOAD_MB * 1048576, quota: +USER_QUOTA_MB * 1048576, database: (0, import_node_path4.join)(DATA, "chat.db"), origin: ORIGIN, open: OPEN_REGISTRATION === "1", trustProxy: TRUST_PROXY === "1", voice: { ice, limit: +VOICE_LIMIT, turn: TURN_URLS ? { urls: TURN_URLS.split(","), secret: TURN_SECRET } : void 0 }, push: PUSH === "1" && ORIGIN?.startsWith("https:") ? { contact: new URL(ORIGIN).origin } : void 0, publicDir: process.env.PUBLIC_DIR || "chat/public" });
  const port = await app.listen(+PORT, HOST);
  console.log("OpenStream Chat is ready at " + (ORIGIN || "http://127.0.0.1:" + port));
  if (app.setupCode()) console.log("Nobody has an account yet. Setup code for the first one: " + app.setupCode());
  if (BACKUP_DIR) daily(BACKUP_DIR);
  for (const s of ["SIGINT", "SIGTERM"]) process.once(s, () => (stun?.close(), app).close().then(() => process.exit(0)));
}
main().catch((e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${PORT} is already in use. OpenStream Chat may already be running.` : e);
  process.exit(1);
});
