from unittest import TestCase
from unittest.mock import patch
import http.client
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import threading
import subprocess
import test_agent
import check_public_channels as public
from ultimate_channel_agent import quality,device_status,local_models,offline_engines,loopback_text,base,google


class Device(TestCase):
    def test_device_no_content_or_inference(self):
        def deny(*a,**kw):raise AssertionError("Unexpected content, write or inference")
        with patch.object(base,"save",deny),patch.object(google,"request",deny),patch.object(local_models,"chat",deny),\
             patch.object(offline_engines,"encode",deny),patch.object(offline_engines,"bge_folder",return_value="local-only"),\
             patch.object(loopback_text,"paths",return_value=("private-llama","private-model")),\
             patch.object(local_models,"models",return_value=dict(running=True,names=["private-sample"])),\
             patch.object(quality,"speech_capabilities",return_value=dict(model=False,filter=True,ffmpeg=True)):
            state=device_status.inspect()
            self.assertTrue(state["readonlyScopes"])
            self.assertEqual(state["ollama"],dict(running=True,count=1))
            self.assertTrue(state["bge"] and state["qwen"])
            self.assertNotIn("private-",json.dumps(state))
            self.assertNotIn("local-only",json.dumps(state))
            self.assertFalse(state["voice"]["model"])

    def test_ffmpeg_probe(self):
        with patch.object(quality.shutil,"which",return_value="ffmpeg"):
            for answer,expected in [(b"Unknown filter 'whisper'",False),
                    (b"Filter whisper model language queue max_len use_gpu destination format srt",True)]:
                with patch.object(quality.subprocess,"run",return_value=subprocess.CompletedProcess([],0,answer,b"")) as proc:
                    self.assertIs(quality.speech_capabilities()["filter"],expected)
                    self.assertEqual(proc.call_args.args[0][-2:],["-h","filter=whisper"])
            with patch.object(quality.subprocess,"run",side_effect=subprocess.TimeoutExpired("probe",6)):
                self.assertFalse(quality.speech_capabilities()["filter"])

    def test_public_age_and_exclusions(self):
        ref=dict(at=5000,rows=[dict(id=str(n),title="Example",views=count,published=5000-age)
                for n,(age,count) in enumerate([(100,10),(120,20),(140,30),(150,100),(1900,50),(0,1000)])])
        ref["rows"].append(dict(id="live",title="live",published=4900,views=200,live=True))
        ref["rows"].append(dict(id="ad",title="ad",published=4900,views=500,promotion=True))
        summary,ids=public.verify("channel",ref)
        self.assertEqual(ids,set("01234"))
        self.assertEqual(summary,dict(channels=1,rows=5,cohorts=4,flagged=1))
        ref["rows"].append(ref["rows"][0])
        with self.assertRaises(ValueError):public.verify("channel",ref)

    def test_ollama_loopback_http_fixture(self):
        calls=[]
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*a):pass
            def handle_test(self):
                size=int(self.headers.get("content-length",0))
                payload=json.loads(self.rfile.read(size)) if size else None
                calls.append((self.command,self.path,payload))
                response={
                    "/api/tags":dict(models=[dict(name="fixture",size=5000000)]),
                    "/api/show":dict(model_info={"general.architecture":"fixture"},capabilities=["completion","embedding"]),
                    "/api/chat":dict(done=True,message=dict(content="Review [V1]")),
                    "/api/embed":dict(embeddings=[[0,2],[3,0]])
                }.get(self.path)
                self.send_response(200 if response else 404)
                self.send_header("Content-Type","application/json")
                self.end_headers();self.wfile.write(json.dumps(response).encode())
            do_GET=do_POST=handle_test
        connection=http.client.HTTPConnection
        with ThreadingHTTPServer(("127.0.0.1",0),Handler) as srv:
            worker=threading.Thread(target=srv.serve_forever,kwargs={"poll_interval":.05},daemon=True)
            worker.start()
            def route(host,port,**kw):
                self.assertEqual((host,port),("127.0.0.1",11434))
                return connection(host,srv.server_port,**kw)
            try:
                with patch.object(http.client,"HTTPConnection",side_effect=route):
                    self.assertEqual(local_models.chat("fixture","Use supplied data",{"test":"آزمایش"}),"Review [V1]")
                    self.assertEqual(local_models.vectors("fixture",["test","آزمایش"]),[[0,1],[1,0]])
            finally:srv.shutdown();worker.join(5)
        self.assertEqual([x[1] for x in calls],["/api/tags","/api/show","/api/chat","/api/tags","/api/show","/api/embed"])
        self.assertEqual(calls[2][2]["keep_alive"],0)
        self.assertEqual(calls[5][2]["input"],["test","آزمایش"])
