"""Opt-in inference contracts. No external runtime, network or existing profile needed."""
from unittest import TestCase
from unittest.mock import patch,MagicMock
from pathlib import Path
import tempfile
import os
import json
import test_agent
from ultimate_channel_agent import (assistant_lab as assistant,semantic,offline_engines as eng,local_models,
                 local_art,loopback_text as llm,audience_lab,base,google)


class Engines(TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name).resolve()
        self.enterContext(patch.object(base,"HOME",self.root))
        self.enterContext(patch.dict(os.environ,{},clear=True))
        self.enterContext(patch.object(google,"request",side_effect=AssertionError("unexpected external action")))

    def test_engines_opt_in(self):
        with patch.object(local_models,"models",return_value=dict(names=[],running=False)):
            self.assertEqual(local_models.available()["names"],[])
            root=self.root/"models"/"bge-small-en-v1.5"
            root.mkdir(parents=True)
            for name in ("model.safetensors","config.json","vocab.txt"):(root/name).touch()
            self.assertEqual(local_models.available()["names"],[eng.BGE])
            self.assertEqual(local_models.available()["embeddingOnly"],[eng.BGE])
        with self.assertRaises(ValueError):llm.complete([],128)
        self.assertIsNone(eng.image_paths())
        with self.assertRaises(ValueError):local_art.background(dict(engine="comfy",prompt="Sea",model=str(root)))

    def test_worker_environment(self):
        os.environ.update(UCA_QWEN="relative.gguf",UCA_MODEL_PYTHON="relative",UCA_TOKEN="x",API_KEY="test",
                          HTTP_PROXY="http://example.invalid",HF_HUB_OFFLINE="0",UCA_COMFY_ROOT="//invalid/path")
        self.assertIsNone(eng.configured("QWEN"))
        self.assertIsNone(eng.configured("COMFY_ROOT"))
        with patch.object(eng.subprocess,"run",return_value=MagicMock(returncode=0,stdout=b"[]")) as run:
            self.assertEqual(eng.run("encode",{"texts":["test"]},10),b"[]")
            args,kw=run.call_args
            self.assertEqual(args[0][1:3],["-I","-B"])
            self.assertEqual(kw["env"]["HF_HUB_OFFLINE"],"1")
            self.assertFalse(any(x in kw["env"] for x in ["UCA_TOKEN","API_KEY","HTTP_PROXY","UCA_QWEN"]))
            self.assertFalse(Path(kw["cwd"]).exists())

    def test_unsupported_text_not_a_match(self):
        self.assertEqual(semantic.project("يادگيري نورپردازي عكاسي"),"lighting photography")
        self.assertFalse(semantic.project("برای این موضوع مبهم چیکار کنم؟"))
        self.assertFalse(semantic.project("How do I?"))
        with patch.object(eng,"encode",return_value=[[4,3],[3,4]]) as call:
            m=local_models.aligned(eng.BGE,["روش نورپردازی","عبارتی ناشناخته","نور عکس"])
            self.assertEqual(set(m),{0,2})
            self.assertAlmostEqual(m[0][1],.6)
            call.assert_called_once_with(["lighting","lighting photography"])
        with patch.object(eng,"encode",side_effect=AssertionError):
            self.assertEqual(local_models.aligned(eng.BGE,["؟","کلمات ناشناخته"]),{})

    def test_invalid_engine_result(self):
        for result in ([],[[0,0]],[[1,float("nan")]],[[float("inf")]]):
            with patch.object(eng,"encode",return_value=result), self.assertRaises(ValueError):
                local_models.vectors(eng.BGE,["bankroll"])
        with self.assertRaises(ValueError):local_models.vectors(eng.BGE,["x"]*385)

    def test_local_process_cleanup_after_error(self):
        proc=MagicMock()
        proc.poll.return_value=None
        def fail(port,route,token,payload=None):
            if route=="models":
                alias=start.call_args.args[0]
                return dict(data=[dict(id=alias[alias.index("--alias")+1])])
            raise OSError("transient")
        with patch.object(llm,"paths",return_value=("llama-server","local.gguf")), \
             patch.object(llm.subprocess,"Popen",return_value=proc) as start,patch.object(llm,"_request",side_effect=fail):
            with self.assertRaises(ValueError):llm.complete([],200)
            cmd=start.call_args.args[0]
            self.assertEqual(cmd[cmd.index("--host")+1],"127.0.0.1")
            for flag in ["--offline","--no-webui","--no-agent","--no-mmproj"]:self.assertIn(flag,cmd)
            self.assertNotIn(start.call_args.kwargs["env"]["LLAMA_API_KEY"],cmd)
            proc.terminate.assert_called_once()
            proc.wait.assert_called_once()
            self.assertFalse(Path(start.call_args.kwargs["cwd"]).exists())

    def test_missing_query_vector_keeps_matching_words(self):
        with patch.object(local_models,"aligned",return_value={1:[1,0]}):
            info={}
            r=assistant.archive_search(dict(items=[dict(id="x",title="هوانوردی",views=1),dict(id="y",title="پوکر",views=4)]),
                                       "هوانوردی",eng.BGE,info=info)
            self.assertEqual((r[0]["id"],r[0]["method"],info["embedded"]),("x","words",0))

    def test_no_draft_for_missing_data(self):
        with patch.object(local_models,"chat",side_effect=AssertionError("No report")):
            r=assistant.ask(dict(lang="en"),None,{},dict(question="Content idea?",model=eng.QWEN))
            self.assertEqual(r["model"],"")
            self.assertFalse(r["references"])

    def test_metric_winner_beyond_limit(self):
        w=dict(start="a",end="b",source="fixture",items=[
            dict(id=str(i),title="lens "+str(i),views=300-i,gained=i,ctr=None) for i in range(160)])
        def ask(question):
            return assistant.ask(dict(lang="en"),w,{},dict(question=question,model=eng.QWEN))
        with patch.object(local_models,"chat",side_effect=AssertionError("metric must use data")):
            x=ask("lens most subscribers")
            self.assertEqual(x["references"][0]["id"],"159")
            self.assertEqual(x["verification"]["compared"],160)
            self.assertEqual(x["verification"]["citations"],["V1"])
            self.assertEqual(len(x["references"]),6)
            self.assertEqual(ask("بیشترین بازدید")["references"][0]["views"],300)
            self.assertFalse(ask("بازدید مبهم")["references"])
            self.assertIn("unavailable",ask("highest ctr")["answer"])

    def test_evidence_checks(self):
        refs=[dict(title="Outdoor portraits",ref="V1"),dict(title="Lighting for beginners",ref="V2")]
        for text in ["V1","[V9]","[V1] ۱۰۰۰","[V1] هزار بازدید","[V1] تضمینی","[V1] doubled",
                     "www.invalid [V1]","[V1] https://example.invalid","Lighting for beginners [V1]"]:
            self.assertIsNone(assistant.verify_draft(text,refs),text)
        self.assertEqual(assistant.verify_draft("Try Outdoor portraits [V1]",refs),["V1"])

    def test_cover_output_contract(self):
        header=b"\x89PNG\r\n\x1a\n"+b"\x00"*8+(448).to_bytes(4,"big")+(768).to_bytes(4,"big")
        with patch.object(eng,"background",return_value=header):
            with self.assertRaises(ValueError):local_art.background(dict(prompt="Sea",engine="comfy"))
            self.assertTrue(local_art.background(dict(prompt="Sea",engine="comfy",tall=True))["png"])
