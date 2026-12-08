#!/usr/bin/env python3
"""Servidor SMTP falso para pruebas: acepta AUTH LOGIN y guarda el mensaje en el archivo indicado."""
import socketserver, sys, base64
OUT = sys.argv[2]
class H(socketserver.StreamRequestHandler):
    def send(self, s): self.wfile.write((s + "\r\n").encode())
    def handle(self):
        self.send("220 fake ESMTP")
        while True:
            line = self.rfile.readline().decode(errors="ignore").rstrip("\r\n")
            if not line: return
            u = line.upper()
            if u.startswith("EHLO"): self.send("250-fake"); self.send("250 AUTH LOGIN")
            elif u.startswith("AUTH LOGIN"):
                self.send("334 VXNlcm5hbWU6"); user = base64.b64decode(self.rfile.readline().strip()).decode()
                self.send("334 UGFzc3dvcmQ6"); pw = base64.b64decode(self.rfile.readline().strip()).decode()
                if user == "usuario" and pw == "clave": self.send("235 ok")
                else: self.send("535 bad credentials")
            elif u.startswith("MAIL FROM") or u.startswith("RCPT TO"):
                open(OUT, "a").write(line + "\n"); self.send("250 ok")
            elif u == "DATA":
                self.send("354 go"); data = []
                while True:
                    l = self.rfile.readline().decode(errors="ignore")
                    if l.rstrip("\r\n") == ".": break
                    data.append(l)
                open(OUT, "a").write("".join(data) + "\n=====\n"); self.send("250 queued")
            elif u == "QUIT": self.send("221 bye"); return
            else: self.send("250 ok")
socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
