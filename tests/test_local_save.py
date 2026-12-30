"""Incomplete writes never replace a saved file or leave draft fragments behind."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from test_production import base


class Save(TestCase):
    def setUp(self):
        directory=TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.file=Path(directory.name)/"draft.json"
        base.save(self.file,{"title":"متن نخست"})

    def assert_original(self):
        self.assertEqual(list(self.file.parent.iterdir()),[self.file])
        self.assertEqual(base.read(self.file),{"title":"متن نخست"})

    def test_interrupted_flush_and_locked_destination(self):
        for method in ["fsync","replace"]:
            with self.subTest(method=method), patch.object(os,method,side_effect=OSError("interrupted")):
                with self.assertRaises(OSError):base.save(self.file,{"text":"new"})
            self.assert_original()
        base.save(self.file,{"title":"جایگزین"})
        self.assertEqual(base.read(self.file),{"title":"جایگزین"})

    def test_encoding_failure(self):
        with self.assertRaises(UnicodeError):base.save(self.file,{"t":chr(0xd800)})
        self.assert_original()

    def test_duplicate_attempt_after_partial_write(self):
        real=base.tempfile.NamedTemporaryFile
        def interrupted(**kwargs):
            tmp=real(**kwargs)
            write=tmp.write
            def partial(content):
                write(content[:8])
                raise OSError("no space")
            tmp.write=partial
            return tmp
        with patch.object(base.tempfile,"NamedTemporaryFile",interrupted):
            with self.assertRaises(OSError):base.save(self.file,"saved text")
        self.assert_original()

    def test_exclusive_bytes_never_overwrite_an_existing_export(self):
        with self.assertRaises(FileExistsError):base.create_bytes(self.file,b"do not replace")
        self.assert_original()
        dest=self.file.with_suffix(".ics")
        sample="خط اول\r\nline two\r\n".encode()
        with patch.object(os,"fsync",side_effect=OSError("interrupted")):
            with self.assertRaises(OSError):base.create_bytes(dest,sample)
        self.assert_original()
        base.create_bytes(dest,sample)
        self.assertEqual(dest.read_bytes(),sample)

    def test_rehearsal_never_creates_new_export(self):
        from ultimate_channel_agent import rehearsal
        token=rehearsal.ACTIVE.set({})
        try:
            with self.assertRaises(ValueError):base.create_bytes(self.file.with_suffix(".zip"),b"zip")
        finally:rehearsal.ACTIVE.reset(token)
        self.assert_original()
