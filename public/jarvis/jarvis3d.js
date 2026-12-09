(function () {
  "use strict";
  if (!window.THREE) return;
  var THREE = window.THREE;

  function tex(w, h, draw) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function leafTexture() {
    return tex(256, 128, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#c9d1d9");
      g.addColorStop(0.5, "#8d969f");
      g.addColorStop(1, "#5f6870");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      x.strokeStyle = "#3c434a";
      x.lineWidth = 6;
      x.strokeRect(3, 3, w - 6, h - 6);
      x.strokeStyle = "#3a4148";
      x.lineWidth = 7;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(128, 94);
      x.bezierCurveTo(78, 78, 88, 42, 120, 44);
      x.bezierCurveTo(146, 46, 144, 70, 126, 68);
      x.bezierCurveTo(116, 66, 118, 56, 128, 58);
      x.stroke();
      x.beginPath();
      x.moveTo(128, 94);
      x.lineTo(170, 108);
      x.lineTo(128, 112);
      x.closePath();
      x.fillStyle = "#3a4148";
      x.fill();
    });
  }

  function seriousCloth() {
    return tex(512, 512, function (x, w, h) {
      x.fillStyle = "#141519";
      x.fillRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) {
        x.fillStyle = "rgba(255,255,255," + (Math.random() * 0.025).toFixed(3) + ")";
        x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      function cloud(cx, cy, s, rot) {
        x.save();
        x.translate(cx, cy);
        x.rotate(rot);
        x.scale(s, s);
        x.beginPath();
        x.arc(-18, 6, 13, 0, 6.3);
        x.arc(0, -4, 16, 0, 6.3);
        x.arc(19, 6, 13, 0, 6.3);
        x.arc(0, 12, 15, 0, 6.3);
        x.closePath();
        x.fillStyle = "#b3121f";
        x.fill();
        x.lineWidth = 3;
        x.strokeStyle = "#f4e9ea";
        x.stroke();
        x.restore();
      }
      cloud(120, 150, 1.1, 0.2);
      cloud(360, 110, 0.85, -0.3);
      cloud(300, 330, 1.25, 0.1);
      cloud(90, 400, 0.8, -0.15);
      cloud(430, 420, 0.9, 0.35);
    });
  }

  function friendlyCloth() {
    return tex(512, 512, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#23242c");
      g.addColorStop(0.55, "#181920");
      g.addColorStop(1, "#101116");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      x.strokeStyle = "rgba(255,255,255,.10)";
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(w / 2, 0);
      x.lineTo(w / 2, h);
      x.stroke();
      x.strokeStyle = "rgba(255,255,255,.06)";
      for (var i = 0; i < 8; i++) {
        x.beginPath();
        x.moveTo(0, i * 64 + 10);
        x.lineTo(w, i * 64 + 10);
        x.stroke();
      }
      x.strokeStyle = "rgba(220,230,240,.5)";
      x.lineWidth = 4;
      x.beginPath();
      x.moveTo(w / 2 - 26, 20);
      x.lineTo(w / 2 - 34, 150);
      x.moveTo(w / 2 + 26, 20);
      x.lineTo(w / 2 + 34, 150);
      x.stroke();
    });
  }

  function sharinganTexture() {
    return tex(256, 256, function (x, w, h) {
      var g = x.createRadialGradient(128, 128, 10, 128, 128, 122);
      g.addColorStop(0, "#ff3b30");
      g.addColorStop(0.55, "#c4101d");
      g.addColorStop(0.85, "#7d0a13");
      g.addColorStop(1, "#2a0308");
      x.fillStyle = g;
      x.beginPath();
      x.arc(128, 128, 122, 0, 6.3);
      x.fill();
      x.strokeStyle = "#1a0104";
      x.lineWidth = 10;
      x.beginPath();
      x.arc(128, 128, 118, 0, 6.3);
      x.stroke();
      x.fillStyle = "#0a0002";
      x.beginPath();
      x.arc(128, 128, 34, 0, 6.3);
      x.fill();
      for (var i = 0; i < 3; i++) {
        x.save();
        x.translate(128, 128);
        x.rotate((i * Math.PI * 2) / 3);
        x.beginPath();
        x.arc(0, -72, 15, 0, 6.3);
        x.fill();
        x.beginPath();
        x.moveTo(-13, -70);
        x.quadraticCurveTo(4, -50, 14, -34);
        x.quadraticCurveTo(0, -42, -6, -56);
        x.closePath();
        x.fill();
        x.restore();
      }
    });
  }

  function irisTexture() {
    return tex(256, 256, function (x, w, h) {
      var g = x.createRadialGradient(128, 128, 8, 128, 128, 124);
      g.addColorStop(0, "#4a2a18");
      g.addColorStop(0.5, "#2a150c");
      g.addColorStop(1, "#0b0503");
      x.fillStyle = g;
      x.beginPath();
      x.arc(128, 128, 122, 0, 6.3);
      x.fill();
      x.fillStyle = "#050101";
      x.beginPath();
      x.arc(128, 128, 42, 0, 6.3);
      x.fill();
      x.strokeStyle = "rgba(255,255,255,.18)";
      x.lineWidth = 2;
      for (var i = 0; i < 24; i++) {
        var a = (i / 24) * Math.PI * 2;
        x.beginPath();
        x.moveTo(128 + Math.cos(a) * 48, 128 + Math.sin(a) * 48);
        x.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
        x.stroke();
      }
    });
  }

  var TX = null;
  function textures() {
    if (TX) return TX;
    TX = {
      leaf: leafTexture(),
      serious: seriousCloth(),
      friendly: friendlyCloth(),
      sharingan: sharinganTexture(),
      iris: irisTexture()
    };
    return TX;
  }

  var shared = { mode: "friendly", sharingan: false, speech: "idle", mouth: 0, energy: 0 };
  var instances = [];
  var running = false;
  var last = 0;
  var paused = false;

  function Character(canvas, kind) {
    this.canvas = canvas;
    this.kind = kind;
    this.ok = false;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance"
      });
    } catch (e) {
      return;
    }
    this.renderer.setClearAlpha(0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    var portrait = kind === "portrait";
    if (portrait) {
      this.camera.position.set(0, 1.44, 1.72);
      this.camera.lookAt(0, 1.44, 0);
    } else if (kind === "hero") {
      this.camera.position.set(0, 1.46, 1.44);
      this.camera.lookAt(0, 1.38, 0);
    } else {
      this.camera.position.set(0, 1.42, 2.0);
      this.camera.lookAt(0, 1.42, 0);
    }

    var hemi = new THREE.HemisphereLight(0xfff6f0, 0x3a1016, 1.35);
    this.scene.add(hemi);
    var key = new THREE.DirectionalLight(0xfff1e6, 2.1);
    key.position.set(2.4, 4.2, 3.2);
    this.scene.add(key);
    var rim = new THREE.DirectionalLight(0xff4d63, 1.1);
    rim.position.set(-3, 2.2, -2.4);
    this.scene.add(rim);
    this.rim = rim;
    var fill = new THREE.DirectionalLight(0xffd9e6, 0.85);
    fill.position.set(-2, 1.2, 2.6);
    this.scene.add(fill);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.modeMix = 0;
    this.shareMix = 0;
    this.mouth = 0;
    this.blink = 0;
    this.nextBlink = 2 + Math.random() * 3;
    this.gestureSeed = Math.random() * 10;
    this.visible = true;
    this.build();
    this.ok = true;
    this.resize();
  }

  Character.prototype.build = function () {
    var T = textures();
    var skinMat = new THREE.MeshStandardMaterial({ color: 0xf6dcc4, roughness: 0.55, metalness: 0.0 });
    var skinShade = new THREE.MeshStandardMaterial({ color: 0xe7c3a6, roughness: 0.65 });
    var hairMat = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.5, metalness: 0.12 });
    var bandMat = new THREE.MeshStandardMaterial({ color: 0x12161f, roughness: 0.88 });
    var metalMat = new THREE.MeshStandardMaterial({ map: T.leaf, metalness: 0.18, roughness: 0.5 });
    var whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f4f1, roughness: 0.28 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0f, roughness: 0.9 });
    var lipMat = new THREE.MeshStandardMaterial({ color: 0x8a4a4c, roughness: 0.55 });
    var cavityMat = new THREE.MeshBasicMaterial({ color: 0x2a0a0c });

    var hoodieMat = new THREE.MeshStandardMaterial({ map: T.friendly, roughness: 0.9, transparent: true, opacity: 1 });
    var cloakMat = new THREE.MeshStandardMaterial({ map: T.serious, roughness: 0.86, transparent: true, opacity: 0 });
    var collarMat = new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.8, transparent: true, opacity: 1 });

    var body = new THREE.Group();
    this.root.add(body);
    this.body = body;

    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.095, 0.22, 20), skinMat);
    neck.position.y = 1.32;
    body.add(neck);

    this.torso = new THREE.Group();
    this.torso.position.y = 0.83;
    body.add(this.torso);
    var torsoGeo = new THREE.CylinderGeometry(0.275, 0.35, 0.84, 30, 3);
    torsoGeo.scale(1, 1, 0.7);
    var hoodie = new THREE.Mesh(torsoGeo, hoodieMat);
    var cloak = new THREE.Mesh(torsoGeo, cloakMat);
    cloak.scale.setScalar(1.014);
    this.hoodie = hoodie;
    this.cloak = cloak;
    this.torso.add(hoodie, cloak);

    var chest = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), hoodieMat);
    chest.position.set(0, 0.3, 0.015);
    chest.scale.set(1, 0.72, 0.66);
    var chestC = new THREE.Mesh(chest.geometry, cloakMat);
    chestC.position.copy(chest.position);
    chestC.scale.copy(chest.scale);
    this.torso.add(chest, chestC);

    var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.215, 0.17, 26, 1, true), collarMat);
    collar.position.y = 1.19;
    collar.scale.z = 0.84;
    body.add(collar);
    this.collar = collar;

    var inner = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.182, 0.17, 22, 1, true), darkMat);
    inner.position.y = 1.19;
    inner.scale.z = 0.86;
    body.add(inner);
    for (var ds = 0; ds < 2; ds++) {
      var dside = ds === 0 ? -1 : 1;
      var cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 6), new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.7 }));
      cord.position.set(dside * 0.045, 1.03, 0.17);
      cord.rotation.x = 0.08;
      body.add(cord);
      var tip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 6), new THREE.MeshStandardMaterial({ color: 0x9aa2a9, roughness: 0.5, metalness: 0.4 }));
      tip.position.set(dside * 0.045, 0.905, 0.178);
      body.add(tip);
    }

    var shoulderGeo = new THREE.SphereGeometry(0.082, 18, 14);
    var sL = new THREE.Mesh(shoulderGeo, hoodieMat);
    sL.position.set(-0.235, 1.17, 0);
    sL.scale.set(1, 0.9, 0.92);
    var sR = sL.clone();
    sR.position.x = 0.235;
    body.add(sL, sR);

    this.arms = [];
    for (var i = 0; i < 2; i++) {
      var side = i === 0 ? -1 : 1;
      var pivot = new THREE.Group();
      pivot.position.set(side * 0.285, 1.17, 0);
      pivot.rotation.z = side * 0.12;
      body.add(pivot);
      var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.4, 16), hoodieMat);
      upper.position.y = -0.2;
      pivot.add(upper);
      var fore = new THREE.Group();
      fore.position.y = -0.4;
      fore.rotation.x = 0.1;
      pivot.add(fore);
      var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.36, 16), hoodieMat);
      lower.position.y = -0.18;
      fore.add(lower);
      var cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.05, 0.045, 16), darkMat);
      cuff.position.y = -0.355;
      fore.add(cuff);
      var hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), skinMat);
      hand.position.y = -0.4;
      hand.scale.set(0.85, 1.2, 0.62);
      fore.add(hand);
      this.arms.push({ pivot: pivot, fore: fore, side: side });
    }

    var headGroup = new THREE.Group();
    headGroup.position.y = 1.46;
    body.add(headGroup);
    this.headGroup = headGroup;

    var profile = [
      [0.0, -0.216], [0.055, -0.209], [0.098, -0.19], [0.135, -0.162],
      [0.165, -0.127], [0.188, -0.086], [0.203, -0.042], [0.21, 0.0],
      [0.208, 0.045], [0.199, 0.094], [0.181, 0.141], [0.15, 0.181],
      [0.106, 0.21], [0.058, 0.223], [0.0, 0.227]
    ].map(function (p) {
      return new THREE.Vector2(p[0], p[1]);
    });
    var headGeo = new THREE.LatheGeometry(profile, 48);
    headGeo.scale(0.9, 1.02, 0.9);
    var skull = new THREE.Mesh(headGeo, skinMat);
    headGroup.add(skull);
    this.skull = skull;

    var earGeo = new THREE.SphereGeometry(0.036, 14, 12);
    var earL = new THREE.Mesh(earGeo, skinShade);
    earL.position.set(-0.192, -0.012, 0.0);
    earL.scale.set(0.42, 1.05, 0.75);
    var earR = earL.clone();
    earR.position.x = 0.192;
    headGroup.add(earL, earR);

    var hairMatDark = hairMat;
    var hairProfile = [
      [0.234, 0.03], [0.231, 0.075], [0.222, 0.12], [0.206, 0.163],
      [0.182, 0.202], [0.148, 0.234], [0.1, 0.256], [0.048, 0.268], [0.0, 0.272]
    ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var hairGeo = new THREE.LatheGeometry(hairProfile, 48);
    hairGeo.scale(1, 1, 0.94);
    var hairCap = new THREE.Mesh(hairGeo, hairMatDark);
    headGroup.add(hairCap);

    var backHair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 26), hairMatDark);
    backHair.position.set(0, -0.025, -0.09);
    backHair.scale.set(1.0, 1.1, 0.72);
    headGroup.add(backHair);
    for (var sh = 0; sh < 2; sh++) {
      var shs = sh === 0 ? -1 : 1;
      var sideMass = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 18), hairMatDark);
      sideMass.position.set(shs * 0.168, 0.015, -0.015);
      sideMass.scale.set(0.62, 1.5, 1.0);
      headGroup.add(sideMass);
    }

    for (var f = 0; f < 15; f++) {
      var a = -1.15 + (f / 14) * 2.3;
      var len = 0.075 + (f % 3) * 0.018 + (1 - Math.abs(a) / 1.15) * 0.028;
      var strand = new THREE.Mesh(new THREE.ConeGeometry(0.021, len, 5), hairMatDark);
      var sx = Math.sin(a) * 0.176;
      var sz = Math.cos(a) * 0.115 + 0.075;
      strand.position.set(sx, 0.118 - len * 0.42, sz);
      strand.rotation.z = a * 0.2;
      strand.rotation.x = Math.PI - 0.28;
      headGroup.add(strand);
    }
    for (var bng = 0; bng < 4; bng++) {
      var bside = bng % 2 === 0 ? -1 : 1;
      var bl = 0.12 + (bng > 1 ? 0.05 : 0);
      var bang = new THREE.Mesh(new THREE.ConeGeometry(0.03, bl, 5), hairMatDark);
      bang.position.set(bside * (0.13 + (bng > 1 ? 0.035 : 0)), 0.075 - bl * 0.3, 0.175);
      bang.rotation.x = Math.PI - 0.55;
      bang.rotation.z = bside * 0.16;
      headGroup.add(bang);
    }
    for (var s2 = 0; s2 < 2; s2++) {
      var sside = s2 === 0 ? -1 : 1;
      var lock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.014, 0.36, 8), hairMatDark);
      lock.position.set(sside * 0.2, -0.05, -0.005);
      lock.rotation.z = sside * 0.05;
      lock.rotation.x = -0.02;
      headGroup.add(lock);
      var lock2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.012, 0.22, 8), hairMatDark);
      lock2.position.set(sside * 0.182, -0.135, 0.03);
      lock2.rotation.z = sside * 0.1;
      lock2.rotation.x = 0.16;
      headGroup.add(lock2);
    }

    var tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, -0.2),
      new THREE.Vector3(0.012, -0.14, -0.245),
      new THREE.Vector3(0.034, -0.3, -0.21),
      new THREE.Vector3(0.044, -0.43, -0.12)
    ]);
    var tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.033, 8, false), hairMatDark);
    headGroup.add(tail);
    var tie = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 12), bandMat);
    tie.position.set(0.004, -0.045, -0.225);
    tie.rotation.x = 0.4;
    headGroup.add(tie);

    var band = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.246, 0.068, 44, 1, true), bandMat);
    band.position.set(0, 0.093, 0);
    band.scale.z = 0.94;
    band.renderOrder = 2;
    headGroup.add(band);
    var plate = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.076, 0.014), metalMat);
    plate.position.set(0, 0.093, 0.238);
    plate.rotation.x = -0.02;
    headGroup.add(plate);
    var plateRim = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.082, 0.007), new THREE.MeshStandardMaterial({ color: 0x7d868d, roughness: 0.45, metalness: 0.32 }));
    plateRim.position.set(0, 0.093, 0.232);
    plateRim.rotation.x = -0.02;
    headGroup.add(plateRim);

    var browMat = new THREE.MeshStandardMaterial({ color: 0x0d0f14, roughness: 0.7 });
    this.eyes = [];
    this.brows = [];
    for (var e = 0; e < 2; e++) {
      var es = e === 0 ? -1 : 1;
      var eye = new THREE.Group();
      eye.position.set(es * 0.08, 0.008, 0.17);
      eye.rotation.y = es * 0.18;
      headGroup.add(eye);

      var socket = new THREE.Mesh(new THREE.CircleGeometry(0.046, 26), new THREE.MeshBasicMaterial({ color: 0xb08672 }));
      socket.scale.set(1.22, 0.52, 1);
      socket.position.z = -0.012;
      eye.add(socket);

      var white = new THREE.Mesh(new THREE.SphereGeometry(0.032, 24, 18), whiteMat);
      white.scale.set(1.1, 0.5, 0.28);
      white.position.z = -0.004;
      eye.add(white);

      var irisN = new THREE.Mesh(
        new THREE.CircleGeometry(0.019, 26),
        new THREE.MeshBasicMaterial({ map: T.iris, transparent: true, opacity: 1 })
      );
      irisN.position.z = 0.012;
      eye.add(irisN);

      var irisS = new THREE.Mesh(
        new THREE.CircleGeometry(0.022, 26),
        new THREE.MeshBasicMaterial({ map: T.sharingan, transparent: true, opacity: 0 })
      );
      irisS.position.z = 0.013;
      eye.add(irisS);

      var pupil = new THREE.Mesh(new THREE.CircleGeometry(0.007, 14), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      pupil.position.z = 0.014;
      eye.add(pupil);

      var glint = new THREE.Mesh(new THREE.CircleGeometry(0.005, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      glint.position.set(-0.006, 0.009, 0.015);
      eye.add(glint);

      var lid = new THREE.Mesh(new THREE.SphereGeometry(0.037, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), skinMat);
      lid.position.set(0, 0.005, -0.006);
      lid.scale.set(1.18, 1.0, 0.5);
      eye.add(lid);

      var lash = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.007, 0.01), browMat);
      lash.position.set(0, 0.024, 0.016);
      lash.rotation.z = -es * 0.04;
      eye.add(lash);

      this.eyes.push({ group: eye, lid: lid, irisN: irisN, irisS: irisS, pupil: pupil });

      var brow = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.01, 0.012), browMat);
      brow.position.set(es * 0.089, 0.068, 0.186);
      brow.rotation.z = -es * 0.14;
      headGroup.add(brow);
      this.brows.push({ mesh: brow, side: es });

      var tear = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.032, 0.005), new THREE.MeshStandardMaterial({ color: 0xd7b49a, roughness: 0.9 }));
      tear.position.set(es * 0.048, -0.03, 0.178);
      tear.rotation.z = -es * 0.18;
      headGroup.add(tear);
    }

    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 12), skinShade);
    nose.position.set(0, -0.048, 0.172);
    nose.rotation.x = 1.4;
    nose.scale.z = 0.72;
    headGroup.add(nose);
    var noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), skinShade);
    noseTip.position.set(0, -0.066, 0.175);
    headGroup.add(noseTip);

    var mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.113, 0.157);
    headGroup.add(mouthGroup);
    this.mouthGroup = mouthGroup;

    var cavity = new THREE.Mesh(new THREE.CircleGeometry(0.028, 24), cavityMat);
    cavity.scale.set(1, 0.22, 1);
    mouthGroup.add(cavity);
    this.mouthMesh = cavity;

    var tongue = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 12), new THREE.MeshStandardMaterial({ color: 0x8f3a3f, roughness: 0.6 }));
    tongue.position.set(0, -0.022, 0.004);
    tongue.scale.set(1.05, 0.35, 0.4);
    mouthGroup.add(tongue);
    this.tongue = tongue;

    var teeth = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.007, 0.004), new THREE.MeshStandardMaterial({ color: 0xf3efe8, roughness: 0.35 }));
    teeth.position.set(0, 0.013, 0.007);
    mouthGroup.add(teeth);
    this.teeth = teeth;

    var lipTop = new THREE.Mesh(new THREE.SphereGeometry(0.019, 18, 12), lipMat);
    lipTop.scale.set(1.7, 0.16, 0.28);
    lipTop.position.set(0, 0.005, 0.01);
    mouthGroup.add(lipTop);

    var lipBottom = new THREE.Mesh(new THREE.SphereGeometry(0.017, 18, 12), lipMat);
    lipBottom.scale.set(1.62, 0.2, 0.28);
    lipBottom.position.set(0, -0.011, 0.009);
    mouthGroup.add(lipBottom);
    this.lipBottom = lipBottom;
  };


  Character.prototype.resize = function () {
    if (!this.ok) return;
    var w = this.canvas.clientWidth || this.canvas.parentElement.clientWidth || 300;
    var h = this.canvas.clientHeight || this.canvas.parentElement.clientHeight || 300;
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    var aspect = w / h;
    var baseZ = this.kind === "portrait" ? 1.72 : this.kind === "hero" ? 1.44 : 2.0;
    if (aspect > 1.9) baseZ *= 1 + (aspect - 1.9) * 0.18;
    this.camera.position.z = baseZ;
    this.camera.updateProjectionMatrix();
  };

  Character.prototype.applyShared = function () {
    var mode = shared.mode === "serious" ? 1 : 0;
    this.modeMix += (mode - this.modeMix) * 0.08;
    var share = shared.sharingan ? 1 : 0;
    this.shareMix += (share - this.shareMix) * 0.1;

    this.hoodie.material.opacity = 1 - this.modeMix;
    this.cloak.material.opacity = this.modeMix;
    this.collar.material.color.setRGB(0.06 + this.modeMix * 0.02, 0.07, 0.09);

    this.eyes.forEach(function (e) {
      e.irisS.material.opacity = this.shareMix;
      e.irisN.material.opacity = 1 - this.shareMix;
      e.pupil.material.opacity = 1;
    }, this);

    this.brows.forEach(function (b) {
      var baseY = 0.108;
      b.mesh.position.y = baseY - this.modeMix * 0.016;
      b.mesh.rotation.z = -b.side * (0.1 + this.modeMix * 0.2);
    }, this);

    this.rim.color.setRGB(1, 0.3 - this.modeMix * 0.1, 0.39 - this.modeMix * 0.2);
    this.rim.intensity = 1.1 + this.modeMix * 0.5;
  };

  Character.prototype.update = function (dt, t) {
    if (!this.ok) return;
    this.applyShared();

    var speech = shared.speech;
    var speaking = speech === "speaking";
    var listening = speech === "listening";
    var targetMouth = speaking ? Math.max(shared.mouth, 0.1 + 0.08 * Math.sin(t * 9)) : 0;
    this.mouth += (targetMouth - this.mouth) * Math.min(1, dt * 16);
    var open = Math.min(1, this.mouth);
    this.mouthMesh.scale.y = 0.02 + open * 2.3;
    this.mouthMesh.scale.x = 1 - open * 0.08;
    this.mouthMesh.visible = open > 0.03;
    this.mouthGroup.position.y = -0.113 - open * 0.004;
    this.lipBottom.position.y = -0.011 - open * 0.032;
    this.lipBottom.scale.x = 1.62 - open * 0.1;
    this.tongue.scale.set(1.05, 0.2 + open * 0.7, 0.4);
    this.tongue.position.y = -0.03 - open * 0.014;
    this.tongue.visible = open > 0.06;
    this.teeth.scale.y = 0.2 + open * 1.2;
    this.teeth.visible = open > 0.04;

    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 1;
      this.nextBlink = 2.4 + Math.random() * 3.6;
    }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - dt * 7);
    var blinkAmt = Math.sin(this.blink * Math.PI);
    this.eyes.forEach(function (e) {
      e.lid.scale.y = 1.0 + blinkAmt * 7.5;
      e.lid.position.y = 0.005 - blinkAmt * 0.018;
    });

    var serious = this.modeMix;
    var idleSway = Math.sin(t * 0.45 + this.gestureSeed) * (0.06 - serious * 0.03);
    var listenTilt = listening ? Math.sin(t * 1.6) * 0.02 + 0.05 : 0;
    this.headGroup.rotation.y = idleSway + listenTilt;
    this.headGroup.rotation.x = (listening ? -0.05 : 0.01) + Math.sin(t * 0.7) * 0.012;
    this.headGroup.rotation.z = listening ? 0.03 : 0;
    this.headGroup.position.y = 1.52 + Math.sin(t * 1.15) * 0.004;

    this.torso.scale.y = 1 + Math.sin(t * 1.1) * 0.006;
    this.body.position.y = Math.sin(t * 1.1) * 0.004;

    var gesture = 0;
    if (speaking) {
      gesture = Math.sin(t * 1.25 + this.gestureSeed) * 0.09;
      var pulse = Math.max(0, Math.sin(t * 0.55 + this.gestureSeed));
      gesture += Math.pow(pulse, 6) * 0.22;
    } else if (listening) {
      gesture = -0.03;
    }
    var armR = this.arms[1];
    var armL = this.arms[0];
    armR.pivot.rotation.x = -gesture;
    armR.pivot.rotation.z = 0.13 + gesture * 0.4;
    armR.fore.rotation.x = 0.12 + Math.max(0, gesture) * 1.2;
    armL.pivot.rotation.x = gesture * 0.35;
    armL.pivot.rotation.z = -0.13 - gesture * 0.1;

    this.renderer.render(this.scene, this.camera);
  };

  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (paused) return;
    var t = now / 1000;
    var dt = last ? Math.min(0.05, t - last) : 0.016;
    last = t;
    for (var i = 0; i < instances.length; i++) {
      if (instances[i].visible) instances[i].update(dt, t);
    }
  }

  function mountAll() {
    var nodes = document.querySelectorAll("canvas[data-c3d]");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.dataset.c3dMounted) continue;
      n.dataset.c3dMounted = "1";
      var c = new Character(n, n.dataset.c3d);
      if (!c.ok) {
        n.style.display = "none";
        continue;
      }
      instances.push(c);
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () {
          instances.forEach(function (x) {
            x.resize();
          });
        });
        ro.observe(n);
      }
    }
    if (instances.length) {
      document.body.classList.add("has3d");
      if (!running) {
        running = true;
        requestAnimationFrame(loop);
      }
    }
  }

  function setMode(mode) {
    shared.mode = mode === "serious" ? "serious" : "friendly";
  }
  function setSharingan(on) {
    shared.sharingan = !!on;
  }
  function setState(s) {
    shared.speech = s || "idle";
    if (shared.speech !== "speaking") shared.mouth = 0;
  }
  function setMouth(v) {
    shared.mouth = Math.max(0, Math.min(1, v || 0));
  }

  document.addEventListener("visibilitychange", function () {
    paused = document.hidden;
  });
  window.addEventListener("resize", function () {
    instances.forEach(function (x) {
      x.resize();
    });
  });

  window.Jarvis3D = {
    mountAll: mountAll,
    setMode: setMode,
    setSharingan: setSharingan,
    setState: setState,
    setMouth: setMouth,
    get state() {
      return shared;
    }
  };
})();
